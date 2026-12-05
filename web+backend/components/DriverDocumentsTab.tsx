'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  FolderOpen,
  Plus,
  Trash2,
} from 'lucide-react';
import { DocumentViewerModal } from '@/components/ui/DocumentViewerModal';
import { FileUploadField, isPdfStorageReference } from '@/components/ui/FileUploadField';
import {
  DRIVER_DOCUMENT_CATALOG,
  type DocumentExpiryState,
  type DriverDocumentChecklistItem,
  type DriverDocumentChecklistSummary,
  type DriverDocumentSection,
  type DriverDocumentType,
  type StoredDriverDocumentRecord,
} from '@/lib/driver-documents';
import { PRIMARY_BUTTON_CLASS, SHARED_INPUT_CLASS, SHARED_SELECT_CLASS } from '@/lib/ui-styles';

interface DriverDocumentsResponse {
  documents: StoredDriverDocumentRecord[];
  checklist: DriverDocumentChecklistItem[];
  summary: DriverDocumentChecklistSummary;
}

export interface DriverDocumentsTabProps {
  driverId: string;
  driverName: string;
  onDocumentsChanged?: () => void;
}

const SECTION_ORDER: readonly DriverDocumentSection[] = [
  'Residency & Passport',
  'Employment',
  'License & TGA',
  'Medical',
  'Compliance',
];

export function groupChecklistBySection(
  checklist: readonly DriverDocumentChecklistItem[]
): Array<{ section: DriverDocumentSection; items: DriverDocumentChecklistItem[] }> {
  return SECTION_ORDER.map((section) => ({
    section,
    items: checklist.filter((item) => item.section === section),
  })).filter((group) => group.items.length > 0);
}

export function formatDocumentDateLabel(dateValue: string | Date | null | undefined): string {
  if (!dateValue) {
    return '—';
  }
  const parsed = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  return parsed.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function renderExpiryBadge(expiryStatus: DocumentExpiryState) {
  if (expiryStatus === 'EXPIRED') {
    return (
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--destructive)] bg-[var(--destructive)]/10 px-1.5 py-0.5 rounded">
        Expired
      </span>
    );
  }
  if (expiryStatus === 'EXPIRING_SOON') {
    return (
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--warning)] bg-[var(--warning)]/10 px-1.5 py-0.5 rounded">
        Expiring Soon
      </span>
    );
  }
  if (expiryStatus === 'VALID') {
    return (
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--success)] bg-[var(--success)]/10 px-1.5 py-0.5 rounded">
        Valid
      </span>
    );
  }
  return null;
}

export function DriverDocumentsTab({
  driverId,
  driverName,
  onDocumentsChanged,
}: DriverDocumentsTabProps) {
  const [checklist, setChecklist] = useState<DriverDocumentChecklistItem[]>([]);
  const [storedDocuments, setStoredDocuments] = useState<StoredDriverDocumentRecord[]>([]);
  const [summary, setSummary] = useState<DriverDocumentChecklistSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [savingDocType, setSavingDocType] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newDocType, setNewDocType] = useState<DriverDocumentType>('OTHER');
  const [newTitle, setNewTitle] = useState('');
  const [newReferenceNo, setNewReferenceNo] = useState('');
  const [newExpiryDate, setNewExpiryDate] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newFileUrl, setNewFileUrl] = useState('');
  const [submittingNew, setSubmittingNew] = useState(false);
  const [viewerDocument, setViewerDocument] = useState<{ url: string; title: string } | null>(null);

  const fetchDocumentsSnapshot = useCallback(async (): Promise<DriverDocumentsResponse> => {
    const response = await fetch(`/api/drivers/${driverId}/documents`, {
      cache: 'no-store',
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      throw new Error(failure.error || 'Failed to load driver documents');
    }
    return (await response.json()) as DriverDocumentsResponse;
  }, [driverId]);

  const loadDriverDocuments = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const payload = await fetchDocumentsSnapshot();
      setChecklist(Array.isArray(payload.checklist) ? payload.checklist : []);
      setStoredDocuments(Array.isArray(payload.documents) ? payload.documents : []);
      setSummary(payload.summary || null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to load driver documents');
    } finally {
      setLoading(false);
    }
  }, [fetchDocumentsSnapshot]);

  useEffect(() => {
    let isCancelled = false;
    fetchDocumentsSnapshot()
      .then((payload) => {
        if (isCancelled) {
          return;
        }
        setChecklist(Array.isArray(payload.checklist) ? payload.checklist : []);
        setStoredDocuments(Array.isArray(payload.documents) ? payload.documents : []);
        setSummary(payload.summary || null);
        setErrorMessage('');
      })
      .catch((error) => {
        if (!isCancelled) {
          setErrorMessage(error instanceof Error ? error.message : 'Failed to load driver documents');
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [fetchDocumentsSnapshot]);

  const handleSlotFileChange = async (
    item: DriverDocumentChecklistItem,
    nextUrl: string
  ) => {
    setErrorMessage('');
    setSavingDocType(item.docType);
    try {
      if (!nextUrl && item.storedDocumentId) {
        const deleteResponse = await fetch(
          `/api/drivers/${driverId}/documents/${item.storedDocumentId}`,
          { method: 'DELETE' }
        );
        if (!deleteResponse.ok) {
          const failure = await deleteResponse.json().catch(() => ({}));
          throw new Error(failure.error || 'Failed to remove document');
        }
      } else if (nextUrl) {
        const saveResponse = await fetch(`/api/drivers/${driverId}/documents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            docType: item.docType,
            title: item.label,
            fileUrl: nextUrl,
            referenceNo: item.referenceNo,
            issueDate: item.issueDate,
            expiryDate: item.expiryDate,
            replaceExistingType: true,
          }),
        });
        if (!saveResponse.ok) {
          const failure = await saveResponse.json().catch(() => ({}));
          throw new Error(failure.error || 'Failed to store document');
        }
      }
      await loadDriverDocuments();
      onDocumentsChanged?.();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to update document');
    } finally {
      setSavingDocType(null);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    setErrorMessage('');
    try {
      const response = await fetch(`/api/drivers/${driverId}/documents/${docId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(failure.error || 'Failed to delete document');
      }
      await loadDriverDocuments();
      onDocumentsChanged?.();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to delete document');
    }
  };

  const handleCreateCustomDocument = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newFileUrl.trim()) {
      setErrorMessage('Please upload a file before saving.');
      return;
    }

    setSubmittingNew(true);
    setErrorMessage('');
    try {
      const response = await fetch(`/api/drivers/${driverId}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docType: newDocType,
          title: newTitle.trim() || undefined,
          fileUrl: newFileUrl.trim(),
          referenceNo: newReferenceNo.trim() || null,
          expiryDate: newExpiryDate || null,
          notes: newNotes.trim() || null,
          replaceExistingType: false,
        }),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(failure.error || 'Failed to add document');
      }
      setNewDocType('OTHER');
      setNewTitle('');
      setNewReferenceNo('');
      setNewExpiryDate('');
      setNewNotes('');
      setNewFileUrl('');
      setShowAddForm(false);
      await loadDriverDocuments();
      onDocumentsChanged?.();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save document');
    } finally {
      setSubmittingNew(false);
    }
  };

  if (loading) {
    return (
      <div className="py-10 text-center text-sm text-[var(--muted)]">
        Loading stored documents for {driverName}...
      </div>
    );
  }

  const groupedSections = groupChecklistBySection(checklist);

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div className="px-3 py-2 rounded-lg bg-[var(--destructive)]/10 border border-[var(--destructive)]/20 text-xs text-[var(--destructive)]">
          {errorMessage}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Stored</p>
            <p className="mt-1 text-lg font-semibold text-[var(--success)] tabular-nums">
              {summary.uploadedCount} / {summary.totalCount}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Missing</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{summary.missingCount}</p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Expiring (30d)</p>
            <p className="mt-1 text-lg font-semibold text-[var(--warning)] tabular-nums">
              {summary.expiringSoonCount}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Expired</p>
            <p className="mt-1 text-lg font-semibold text-[var(--destructive)] tabular-nums">
              {summary.expiredCount}
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
            Required & Compliance Documents
          </h3>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            All documents referenced across {driverName}&apos;s profile tabs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((previous) => !previous)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] hover:bg-[var(--surface)] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddForm ? 'Close' : 'Add File'}</span>
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateCustomDocument}
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--muted)] uppercase tracking-wider mb-1">
                Document Type
              </label>
              <select
                className={SHARED_SELECT_CLASS}
                value={newDocType}
                onChange={(event) => setNewDocType(event.target.value as DriverDocumentType)}
              >
                {DRIVER_DOCUMENT_CATALOG.map((definition) => (
                  <option key={definition.docType} value={definition.docType}>
                    {definition.label}
                  </option>
                ))}
                <option value="OTHER">Other Supplementary Document</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--muted)] uppercase tracking-wider mb-1">
                Document Title
              </label>
              <input
                className={SHARED_INPUT_CLASS}
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="e.g. Renewed Iqama 2027"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--muted)] uppercase tracking-wider mb-1">
                Reference Number
              </label>
              <input
                className={SHARED_INPUT_CLASS}
                value={newReferenceNo}
                onChange={(event) => setNewReferenceNo(event.target.value)}
                placeholder="Document / Certificate number"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--muted)] uppercase tracking-wider mb-1">
                Expiry Date
              </label>
              <input
                type="date"
                className={SHARED_INPUT_CLASS}
                value={newExpiryDate}
                onChange={(event) => setNewExpiryDate(event.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--muted)] uppercase tracking-wider mb-1">
              Scan or PDF File
            </label>
            <FileUploadField
              value={newFileUrl}
              onChange={setNewFileUrl}
              folder={
                newDocType === 'MEDICAL_CERTIFICATE' || newDocType === 'DRUG_TEST'
                  ? 'drivers/medical'
                  : 'drivers/documents'
              }
              accept="image/*,application/pdf"
              placeholder="Upload image or PDF"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              className={SHARED_INPUT_CLASS}
              value={newNotes}
              onChange={(event) => setNewNotes(event.target.value)}
              placeholder="Optional verification notes"
            />
            <button
              type="submit"
              disabled={submittingNew}
              className={`${PRIMARY_BUTTON_CLASS} whitespace-nowrap`}
            >
              {submittingNew ? 'Saving...' : 'Save Document'}
            </button>
          </div>
        </form>
      )}

      {groupedSections.map((group) => (
        <div key={group.section} className="space-y-2.5">
          <h4 className="text-[11px] font-semibold text-[var(--muted)] uppercase tracking-wider pb-1.5 border-b border-[var(--border)]">
            {group.section}
          </h4>
          <div className="grid grid-cols-1 gap-2.5">
            {group.items.map((item) => {
              const isImageFile = item.fileUrl ? !isPdfStorageReference(item.fileUrl) : false;
              const isBusy = savingDocType === item.docType;

              return (
                <div
                  key={item.docType}
                  className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {item.fileUrl && isImageFile ? (
                      <Image
                        src={item.fileUrl}
                        alt={item.label}
                        width={44}
                        height={44}
                        unoptimized
                        className="w-11 h-11 rounded-md object-cover border border-[var(--border)] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-md bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
                        {item.hasFile ? (
                          <FileText className="w-5 h-5 text-[var(--accent)]" />
                        ) : (
                          <FolderOpen className="w-5 h-5 text-[var(--muted)]" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{item.label}</span>
                        {item.hasFile ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--success)] bg-[var(--success)]/10 px-1.5 py-0.5 rounded">
                            <CheckCircle2 className="w-3 h-3" />
                            Stored
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.5 rounded">
                            <AlertTriangle className="w-3 h-3" />
                            Missing File
                          </span>
                        )}
                        {renderExpiryBadge(item.expiryStatus)}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-xs text-[var(--muted)]">
                        {item.referenceNo && (
                          <span className="font-mono">Ref: {item.referenceNo}</span>
                        )}
                        {item.issueDate && (
                          <span>Issued: {formatDocumentDateLabel(item.issueDate)}</span>
                        )}
                        {item.expiryDate && (
                          <span>Expires: {formatDocumentDateLabel(item.expiryDate)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:w-72 shrink-0">
                    <div className="flex-1">
                      <FileUploadField
                        value={item.fileUrl || ''}
                        onChange={(nextUrl) => handleSlotFileChange(item, nextUrl)}
                        folder={item.storageFolder}
                        accept="image/*,application/pdf"
                        compact
                      />
                    </div>
                    {isBusy && (
                      <span className="text-[11px] text-[var(--muted)]">Saving...</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="space-y-2.5">
        <h4 className="text-[11px] font-semibold text-[var(--muted)] uppercase tracking-wider pb-1.5 border-b border-[var(--border)]">
          All Uploaded Files ({storedDocuments.length})
        </h4>
        {storedDocuments.length === 0 ? (
          <p className="text-xs text-[var(--muted)] py-3">
            No files have been uploaded for this driver yet.
          </p>
        ) : (
          <div className="space-y-2">
            {storedDocuments.map((record) => (
              <div
                key={record.id}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{record.title}</p>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5">
                    {record.docType.replace(/_/g, ' ')}
                    {record.referenceNo ? ` • ${record.referenceNo}` : ''}
                    {record.expiryDate
                      ? ` • Exp: ${formatDocumentDateLabel(record.expiryDate)}`
                      : ''}
                    {` • Uploaded ${formatDocumentDateLabel(record.createdAt)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {record.fileUrl && (
                    <button
                      type="button"
                      onClick={() => setViewerDocument({ url: record.fileUrl || '', title: record.title })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>View</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteDocument(record.id)}
                    aria-label={`Delete ${record.title}`}
                    className="p-1.5 rounded border border-[var(--border)] text-[var(--muted)] hover:text-[var(--destructive)] hover:border-[var(--destructive)]/40 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <DocumentViewerModal
        isOpen={Boolean(viewerDocument)}
        fileUrl={viewerDocument?.url || ''}
        title={viewerDocument?.title}
        onClose={() => setViewerDocument(null)}
      />
    </div>
  );
}
