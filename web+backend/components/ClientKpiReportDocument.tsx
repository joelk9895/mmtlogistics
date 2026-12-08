'use client';

import React from 'react';
import Image from 'next/image';
import type { ClientKpiReportData } from '@/lib/kpi-report';

interface ClientKpiReportDocumentProps {
  report: ClientKpiReportData;
  companyName?: string;
  executiveNote?: string;
}

function formatShortDate(isoValue: string | null | undefined): string {
  if (!isoValue) {
    return '—';
  }
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  return parsed.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatMoney(amount: number | null | undefined, currency = 'SAR'): string {
  if (amount === null || amount === undefined) {
    return '—';
  }
  return `${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${currency}`;
}

function formatPercent(value: number | null): string {
  if (value === null) {
    return 'N/A';
  }
  return `${value}%`;
}

function formatSlaBadgeStyle(slaStatus: string): string {
  if (slaStatus === 'ON_TIME') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (slaStatus === 'LATE') {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  return 'bg-neutral-100 text-neutral-600 border-neutral-200';
}

function formatSlaLabel(slaStatus: string): string {
  if (slaStatus === 'ON_TIME') {
    return 'On Time';
  }
  if (slaStatus === 'LATE') {
    return 'Delayed';
  }
  return 'Unscheduled';
}

export default function ClientKpiReportDocument({
  report,
  companyName = 'MMT Logistics',
  executiveNote = '',
}: ClientKpiReportDocumentProps) {
  const maxTrendCount = Math.max(
    1,
    ...report.trendBuckets.map((bucket) => bucket.totalCount)
  );
  const trimmedNote = executiveNote.trim();
  const reportTitle = report.customer
    ? `Client KPI & SLA Report — ${report.customer.companyName}`
    : 'Fleet Operations & SLA KPI Report — All Clients';

  return (
    <div className="kpi-report-wrapper w-full flex justify-center">
      <article
        id="client-kpi-report-sheet"
        className="kpi-report-sheet w-full max-w-[960px] bg-white text-neutral-900 border border-neutral-300 rounded-xl shadow-xl p-6 sm:p-8 print:max-w-none print:shadow-none print:border-none print:rounded-none print:p-0"
      >
        <header className="border-b-2 border-neutral-200 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 flex items-center justify-center shrink-0">
                <Image
                  src="/images/mmt-logo.png"
                  alt="MMT Logistics Logo"
                  width={56}
                  height={56}
                  unoptimized
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#b8891b]">
                  {companyName}
                </p>
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-neutral-900">
                  CLIENT PERFORMANCE & SLA KPI REPORT
                </h1>
                <p className="text-xs text-neutral-500">
                  MAALAM AL MUDUN FOR TRANSPORTATION · VAT: 31011949890003 · CR: 1013501667
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right text-xs text-neutral-600 space-y-0.5 shrink-0">
              <p className="font-bold text-neutral-900 text-sm">{report.period.label}</p>
              <p className="font-mono">
                {report.period.from} → {report.period.to}
              </p>
              <p>Generated {formatShortDate(report.generatedAt)}</p>
            </div>
          </div>
        </header>

        <section
          aria-label="Client summary"
          className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-neutral-50 border border-neutral-200 rounded-lg p-3.5 text-xs"
        >
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Prepared For
            </span>
            <p className="font-bold text-neutral-900 text-sm mt-0.5">
              {report.customer ? report.customer.companyName : 'All Active Accounts'}
            </p>
            {report.customer && (
              <p className="text-neutral-600 font-mono">{report.customer.accountNumber}</p>
            )}
          </div>

          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Client Contact
            </span>
            <p className="font-semibold text-neutral-900 mt-0.5">
              {report.customer ? report.customer.contactPerson : 'Executive Operations'}
            </p>
            <p className="text-neutral-600">
              {report.customer ? report.customer.email : 'Multi-client consolidated SLA'}
            </p>
          </div>

          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Report Scope
            </span>
            <p className="font-semibold text-neutral-900 mt-0.5">{reportTitle}</p>
            {report.customer?.crNumber && (
              <p className="text-neutral-600 font-mono">CR: {report.customer.crNumber}</p>
            )}
          </div>
        </section>

        {trimmedNote && (
          <section
            aria-label="Executive remarks"
            className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-neutral-800"
          >
            <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-800 mb-1">
              Executive Remarks
            </span>
            <p className="whitespace-pre-wrap leading-relaxed">{trimmedNote}</p>
          </section>
        )}

        <section aria-label="Operational SLA metrics" className="mt-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2.5">
            Operational SLA Summary
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="rounded-lg border border-neutral-200 p-3 bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Total Shipments
              </span>
              <p className="text-xl font-black text-neutral-900 mt-1 tabular-nums">
                {report.summary.totalOrders}
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                {report.summary.inTransitOrders} in transit · {report.summary.pendingOrders} pending
              </p>
            </div>

            <div className="rounded-lg border border-neutral-200 p-3 bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Completion Rate
              </span>
              <p className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
                {report.summary.completionRatePercent}%
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                {report.summary.deliveredOrders} delivered ({report.summary.cancelledOrders} cancelled)
              </p>
            </div>

            <div className="rounded-lg border border-neutral-200 p-3 bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                On-Time SLA
              </span>
              <p className="text-xl font-black text-blue-700 mt-1 tabular-nums">
                {formatPercent(report.summary.onTimeRatePercent)}
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                {report.summary.onTimeDeliveredCount}/{report.summary.onTimeEvaluatedCount} scheduled
              </p>
            </div>

            <div className="rounded-lg border border-neutral-200 p-3 bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                POD Compliance
              </span>
              <p className="text-xl font-black text-neutral-900 mt-1 tabular-nums">
                {report.summary.podCompliancePercent}%
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                {report.summary.podCompliantCount}/{report.summary.deliveredOrders} verified
              </p>
            </div>

            <div className="rounded-lg border border-neutral-200 p-3 bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Avg Transit Time
              </span>
              <p className="text-xl font-black text-neutral-900 mt-1 tabular-nums">
                {report.summary.averageTransitHours !== null
                  ? `${report.summary.averageTransitHours}h`
                  : 'N/A'}
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">Pickup to delivery</p>
            </div>

            <div className="rounded-lg border border-neutral-200 p-3 bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Cargo Handled
              </span>
              <p className="text-lg font-black text-neutral-900 mt-1 tabular-nums">
                {report.summary.totalWeightKg.toLocaleString('en-US')} kg
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                {report.summary.totalPallets} pallets · {report.summary.totalVolumeCbm} CBM
              </p>
            </div>
          </div>
        </section>

        {report.financials && (
          <section aria-label="Financial billing summary" className="mt-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2.5">
              Billing & Collection Summary
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg border border-neutral-200 p-3 bg-neutral-50">
                <span className="text-[10px] font-bold uppercase text-neutral-500">Total Billed</span>
                <p className="text-base font-black text-neutral-900 mt-1 font-mono tabular-nums">
                  {formatMoney(report.financials.totalBilledAmount, report.financials.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 p-3 bg-emerald-50/50">
                <span className="text-[10px] font-bold uppercase text-emerald-700">Paid / Settled</span>
                <p className="text-base font-black text-emerald-800 mt-1 font-mono tabular-nums">
                  {formatMoney(report.financials.paidAmount, report.financials.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-amber-200 p-3 bg-amber-50/50">
                <span className="text-[10px] font-bold uppercase text-amber-800">Outstanding</span>
                <p className="text-base font-black text-amber-900 mt-1 font-mono tabular-nums">
                  {formatMoney(report.financials.unpaidAmount, report.financials.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-neutral-200 p-3 bg-neutral-50">
                <span className="text-[10px] font-bold uppercase text-neutral-500">
                  Collection Rate
                </span>
                <p className="text-base font-black text-neutral-900 mt-1 tabular-nums">
                  {report.financials.collectionRatePercent}%
                </p>
              </div>
            </div>
          </section>
        )}

        {report.shipments.length === 0 ? (
          <section className="mt-6 rounded-lg border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
            No shipments recorded in this reporting period for the selected client scope.
          </section>
        ) : (
          <>
            {report.trendBuckets.length > 0 && (
              <section
                aria-label="Shipment volume trend"
                className="mt-5 break-inside-avoid border border-neutral-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Dispatch Volume & Delivery Trend
                  </h2>
                  <div className="flex items-center gap-3 text-[11px] text-neutral-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-neutral-300 inline-block" /> Total
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#c49a2c] inline-block" /> Delivered
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-10 gap-2 items-end h-28 pt-2">
                  {report.trendBuckets.slice(-10).map((bucket) => {
                    const totalHeightPercent = Math.max(
                      12,
                      Math.round((bucket.totalCount / maxTrendCount) * 100)
                    );
                    const deliveredHeightPercent =
                      bucket.totalCount > 0
                        ? Math.round((bucket.deliveredCount / bucket.totalCount) * 100)
                        : 0;
                    return (
                      <div key={bucket.bucketKey} className="flex flex-col items-center h-full justify-end">
                        <span className="text-[10px] font-mono text-neutral-600 mb-1">
                          {bucket.totalCount}
                        </span>
                        <div
                          className="w-full max-w-[28px] bg-neutral-200 rounded-t relative overflow-hidden"
                          style={{ height: `${totalHeightPercent}%` }}
                        >
                          <div
                            className="absolute bottom-0 left-0 right-0 bg-[#c49a2c]"
                            style={{ height: `${deliveredHeightPercent}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-neutral-500 mt-1 truncate max-w-full">
                          {bucket.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section
              aria-label="Route lanes and cargo mix"
              className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-4 break-inside-avoid"
            >
              <div className="lg:col-span-2 border border-neutral-200 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2.5 bg-neutral-50 border-b border-neutral-200">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                    Top Route Lanes
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500 text-left">
                        <th className="py-2 px-3 font-semibold">Lane</th>
                        <th className="py-2 px-3 font-semibold text-right">Trips</th>
                        <th className="py-2 px-3 font-semibold text-right">Delivered</th>
                        <th className="py-2 px-3 font-semibold text-right">On-Time</th>
                        <th className="py-2 px-3 font-semibold text-right">Avg Transit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {report.laneBreakdown.slice(0, 8).map((lane) => (
                        <tr key={lane.laneLabel}>
                          <td className="py-2 px-3 font-medium text-neutral-900">{lane.laneLabel}</td>
                          <td className="py-2 px-3 text-right font-mono">{lane.orderCount}</td>
                          <td className="py-2 px-3 text-right font-mono">{lane.deliveredCount}</td>
                          <td className="py-2 px-3 text-right font-mono">
                            {formatPercent(lane.onTimeRatePercent)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {lane.averageTransitHours !== null ? `${lane.averageTransitHours}h` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-neutral-200 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2.5 bg-neutral-50 border-b border-neutral-200">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                    Cargo Mix
                  </h2>
                </div>
                <div className="p-3.5 space-y-3">
                  {report.cargoBreakdown.map((cargo) => (
                    <div key={cargo.cargoType} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-neutral-800">{cargo.cargoType}</span>
                        <span className="font-mono text-neutral-600">
                          {cargo.orderCount} ({cargo.sharePercent}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className="h-full bg-[#3e4752] rounded-full"
                          style={{ width: `${cargo.sharePercent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section aria-label="Shipment SLA details" className="mt-5 border border-neutral-200 rounded-lg overflow-hidden">
              <div className="px-3.5 py-2.5 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                  Shipment SLA Log ({report.shipments.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 text-neutral-500 text-left bg-neutral-50/50">
                      <th className="py-2 px-3 font-semibold">Tracking</th>
                      {!report.customer && <th className="py-2 px-3 font-semibold">Client</th>}
                      <th className="py-2 px-3 font-semibold">Route</th>
                      <th className="py-2 px-3 font-semibold">Scheduled</th>
                      <th className="py-2 px-3 font-semibold">Delivered</th>
                      <th className="py-2 px-3 font-semibold">SLA</th>
                      <th className="py-2 px-3 font-semibold">POD</th>
                      <th className="py-2 px-3 font-semibold">Status</th>
                      {report.includeFinancials && (
                        <th className="py-2 px-3 font-semibold text-right">Amount</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {report.shipments.map((shipment) => (
                      <tr key={shipment.id} className="break-inside-avoid">
                        <td className="py-2 px-3 font-mono font-semibold text-neutral-900">
                          {shipment.trackingNumber}
                        </td>
                        {!report.customer && (
                          <td className="py-2 px-3 text-neutral-700">{shipment.customerName}</td>
                        )}
                        <td className="py-2 px-3 text-neutral-800">{shipment.route}</td>
                        <td className="py-2 px-3 text-neutral-600">
                          {formatShortDate(shipment.scheduledDelivery)}
                        </td>
                        <td className="py-2 px-3 text-neutral-600">
                          {formatShortDate(shipment.actualDelivery)}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${formatSlaBadgeStyle(shipment.slaStatus)}`}
                          >
                            {formatSlaLabel(shipment.slaStatus)}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-medium">
                          {shipment.podVerified ? (
                            <span className="text-emerald-700">Verified</span>
                          ) : (
                            <span className="text-neutral-400">Pending</span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-neutral-700">
                          {shipment.status}
                        </td>
                        {report.includeFinancials && (
                          <td className="py-2 px-3 text-right font-mono text-neutral-900">
                            {formatMoney(shipment.totalAmount, shipment.currency || 'SAR')}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        <footer className="mt-6 pt-3 border-t border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-neutral-500">
          <span>
            {companyName} · Haroon Al Rasheed St., Al Sulay, Riyadh · info@maalamalmudun.com
          </span>
          <span className="font-mono">www.maalamalmudun.com</span>
        </footer>
      </article>

      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #ffffff !important;
            color: #111827 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
