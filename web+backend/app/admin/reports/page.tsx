'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  Copy,
  Download,
  Mail,
  MessageSquare,
  Printer,
  RefreshCw,
} from 'lucide-react';
import ClientKpiReportDocument from '@/components/ClientKpiReportDocument';
import { PageHeader, Skeleton } from '@/components/ui/AdminPrimitives';
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS, SHARED_INPUT_CLASS } from '@/lib/ui-styles';
import { isAbortError } from '@/lib/use-debounced-value';
import {
  buildClientKpiSummaryText,
  buildKpiCsvContent,
  buildKpiMailtoHref,
  buildKpiWhatsAppHref,
  type ClientKpiReportData,
  type KpiCustomerSummary,
  type KpiDatePreset,
} from '@/lib/kpi-report';

interface KpiReportApiPayload {
  report: ClientKpiReportData;
  customers: KpiCustomerSummary[];
  companyName?: string;
}

const PRESET_OPTIONS: Array<{ value: KpiDatePreset; label: string }> = [
  { value: 'THIS_MONTH', label: 'This Month' },
  { value: 'LAST_MONTH', label: 'Last Month' },
  { value: 'LAST_30_DAYS', label: 'Last 30 Days' },
  { value: 'LAST_90_DAYS', label: 'Last 90 Days' },
  { value: 'YEAR_TO_DATE', label: 'Year to Date' },
  { value: 'CUSTOM', label: 'Custom Range' },
];

function KpiReportsContent() {
  const searchParams = useSearchParams();
  const initialCustomerId = searchParams.get('customerId')?.trim() || '';

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(initialCustomerId);
  const [hasInitializedSelection, setHasInitializedSelection] = useState<boolean>(
    Boolean(initialCustomerId)
  );
  const [preset, setPreset] = useState<KpiDatePreset>('THIS_MONTH');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [includeFinancials, setIncludeFinancials] = useState<boolean>(false);
  const [executiveNote, setExecutiveNote] = useState<string>('');
  const [showNoteEditor, setShowNoteEditor] = useState<boolean>(false);

  const [customers, setCustomers] = useState<KpiCustomerSummary[]>([]);
  const [report, setReport] = useState<ClientKpiReportData | null>(null);
  const [companyName, setCompanyName] = useState<string>('MMT Logistics');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  const requestReportPayload = useCallback(
    async (signal?: AbortSignal) => {
      const params = new URLSearchParams();
      params.set('customerId', selectedCustomerId || 'ALL');
      params.set('preset', preset);
      params.set('includeFinancials', includeFinancials ? 'true' : 'false');
      if (preset === 'CUSTOM') {
        params.set('from', customFrom);
        params.set('to', customTo);
      }

      const response = await fetch(`/api/admin/kpi-report?${params.toString()}`, {
        signal,
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => null)) as
        | (KpiReportApiPayload & { error?: string })
        | null;

      if (!response.ok || !payload?.report) {
        return { ok: false as const, error: payload?.error || 'Failed to load KPI report data.' };
      }
      return { ok: true as const, payload };
    },
    [selectedCustomerId, preset, customFrom, customTo, includeFinancials]
  );

  const applyLoadedPayload = useCallback(
    (payload: KpiReportApiPayload) => {
      setErrorMessage('');
      setCustomers(payload.customers || []);
      setCompanyName(payload.companyName || 'MMT Logistics');

      if (!hasInitializedSelection && payload.customers.length > 0) {
        setHasInitializedSelection(true);
        setSelectedCustomerId(payload.customers[0].id);
        return;
      }

      setReport(payload.report);
    },
    [hasInitializedSelection]
  );

  const handleManualRefresh = () => {
    if (preset === 'CUSTOM' && (!customFrom || !customTo)) {
      return;
    }
    setLoading(true);
    setErrorMessage('');
    requestReportPayload()
      .then((result) => {
        if (result.ok) {
          applyLoadedPayload(result.payload);
        } else {
          setErrorMessage(result.error);
        }
      })
      .catch(() => {
        setErrorMessage('Network error while generating KPI report.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    if (preset === 'CUSTOM' && (!customFrom || !customTo)) {
      return;
    }
    const controller = new AbortController();
    let isCancelled = false;

    requestReportPayload(controller.signal)
      .then((result) => {
        if (isCancelled) {
          return;
        }
        if (result.ok) {
          applyLoadedPayload(result.payload);
        } else {
          setErrorMessage(result.error);
        }
      })
      .catch((error) => {
        if (!isCancelled && !isAbortError(error)) {
          setErrorMessage('Network error while generating KPI report.');
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setLoading(false);
        }
      });

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [preset, customFrom, customTo, requestReportPayload, applyLoadedPayload]);

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadCsv = () => {
    if (!report) {
      return;
    }
    const csvContent = buildKpiCsvContent(report);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const slugSource = report.customer ? report.customer.accountNumber : 'all-clients';
    anchor.href = objectUrl;
    anchor.download = `MMT-KPI-${slugSource}-${report.period.from}-to-${report.period.to}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
  };

  const summaryText = report
    ? buildClientKpiSummaryText(report, companyName, executiveNote)
    : '';

  const handleCopySummary = async () => {
    if (!summaryText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setErrorMessage('Could not copy summary to clipboard.');
    }
  };

  const reportSubject = report
    ? `${companyName} KPI & SLA Report (${report.period.label})`
    : `${companyName} KPI Report`;

  const mailtoHref = report?.customer
    ? buildKpiMailtoHref(report.customer.email, reportSubject, summaryText)
    : null;

  const whatsappHref = report?.customer
    ? buildKpiWhatsAppHref(report.customer.whatsapp || report.customer.phone, summaryText)
    : null;

  return (
    <div className="pb-20 space-y-6">
      <div className="no-print">
        <PageHeader
          eyebrow="Client Reporting"
          title="Client KPI & SLA Reports"
          subtitle="Generate branded operational and delivery performance reports to send directly to clients."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={loading}
                className={SECONDARY_BUTTON_CLASS}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleCopySummary}
                disabled={!report}
                className={SECONDARY_BUTTON_CLASS}
              >
                {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSummary ? 'Copied' : 'Copy Summary'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={!report}
                className={SECONDARY_BUTTON_CLASS}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              {mailtoHref && (
                <a href={mailtoHref} className={SECONDARY_BUTTON_CLASS}>
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email Client</span>
                </a>
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={SECONDARY_BUTTON_CLASS}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={!report}
                className={PRIMARY_BUTTON_CLASS}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF (A4)</span>
              </button>
            </div>
          }
        />

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label
                htmlFor="kpi-customer-select"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-1.5"
              >
                Target Client
              </label>
              <select
                id="kpi-customer-select"
                value={selectedCustomerId || 'ALL'}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setHasInitializedSelection(true);
                  setSelectedCustomerId(nextValue === 'ALL' ? '' : nextValue);
                }}
                className={SHARED_INPUT_CLASS}
              >
                <option value="ALL">All Clients (Executive Summary)</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.companyName} ({customer.accountNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="kpi-period-preset"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-1.5"
              >
                Reporting Period
              </label>
              <select
                id="kpi-period-preset"
                value={preset}
                onChange={(event) => setPreset(event.target.value as KpiDatePreset)}
                className={SHARED_INPUT_CLASS}
              >
                {PRESET_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--foreground)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeFinancials}
                  onChange={(event) => setIncludeFinancials(event.target.checked)}
                  className="rounded border-[var(--border)]"
                />
                <span>Include Billing / Revenue Summary</span>
              </label>

              <button
                type="button"
                onClick={() => setShowNoteEditor((previous) => !previous)}
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                {showNoteEditor ? 'Hide Remarks' : '+ Add Client Remarks'}
              </button>
            </div>
          </div>

          {preset === 'CUSTOM' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border)]">
              <div>
                <label
                  htmlFor="kpi-custom-from"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-1.5"
                >
                  From Date
                </label>
                <input
                  id="kpi-custom-from"
                  type="date"
                  value={customFrom}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className={SHARED_INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="kpi-custom-to"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-1.5"
                >
                  To Date
                </label>
                <input
                  id="kpi-custom-to"
                  type="date"
                  value={customTo}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className={SHARED_INPUT_CLASS}
                />
              </div>
            </div>
          )}

          {showNoteEditor && (
            <div className="pt-2 border-t border-[var(--border)]">
              <label
                htmlFor="kpi-executive-note"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-1.5"
              >
                Executive Remarks Included on PDF & Summary
              </label>
              <textarea
                id="kpi-executive-note"
                rows={2}
                value={executiveNote}
                onChange={(event) => setExecutiveNote(event.target.value)}
                placeholder="e.g. Zero cold-chain temperature excursions recorded across Riyadh–Jeddah shipments this month."
                className={SHARED_INPUT_CLASS}
              />
            </div>
          )}

          {report?.customer && (
            <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
              <span>
                Recipient: <strong className="text-[var(--foreground)]">{report.customer.contactPerson}</strong>
              </span>
              <span>Email: {report.customer.email || 'Not configured'}</span>
              <span>Phone / WhatsApp: {report.customer.whatsapp || report.customer.phone || 'Not configured'}</span>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-400">
            {errorMessage}
          </div>
        )}
      </div>

      {loading && !report ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      ) : report ? (
        <ClientKpiReportDocument
          report={report}
          companyName={companyName}
          executiveNote={executiveNote}
        />
      ) : null}
    </div>
  );
}

export default function KpiReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <KpiReportsContent />
    </Suspense>
  );
}
