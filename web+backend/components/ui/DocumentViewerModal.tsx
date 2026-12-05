'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { ExternalLink, FileText, Loader2, X } from 'lucide-react';

export function isPdfDocumentUrl(url: string): boolean {
  const withoutQuery = url.split('?')[0]?.trim().toLowerCase() || '';
  return withoutQuery.endsWith('.pdf') || url.trim().toLowerCase().includes('.pdf');
}

export function extractDocumentDisplayName(url: string): string {
  if (!url) {
    return 'Attached file';
  }
  const trimmed = url.trim();
  try {
    const parsed = trimmed.startsWith('/')
      ? new URL(trimmed, 'http://localhost')
      : new URL(trimmed);
    const keyParam = parsed.searchParams.get('key');
    const rawTarget = keyParam || parsed.pathname;
    const rawSegment = rawTarget.split('/').filter(Boolean).pop() || 'Attached file';
    const cleaned = rawSegment.replace(/^[a-f0-9]{12}-/i, '');
    return decodeURIComponent(cleaned);
  } catch {
    return trimmed.split('/').pop() || 'Attached file';
  }
}

export interface DocumentViewerModalProps {
  isOpen: boolean;
  fileUrl: string;
  title?: string;
  onClose: () => void;
}

export function DocumentViewerModal({
  isOpen,
  fileUrl,
  title,
  onClose,
}: DocumentViewerModalProps) {
  const [resolvedUrl, setResolvedUrl] = useState(fileUrl);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !fileUrl) {
      return;
    }

    if (!fileUrl.includes('/api/storage')) {
      return;
    }

    let isCancelled = false;
    const separator = fileUrl.includes('?') ? '&' : '?';

    Promise.resolve().then(() => {
      if (!isCancelled) {
        setResolving(true);
      }
    });

    fetch(`${fileUrl}${separator}mode=url`)
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { url?: string } | null) => {
        if (!isCancelled && payload?.url) {
          setResolvedUrl(payload.url);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!isCancelled) {
          setResolving(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [isOpen, fileUrl]);

  if (!isOpen || !fileUrl) {
    return null;
  }

  const displayUrl = fileUrl.includes('/api/storage') ? resolvedUrl || fileUrl : fileUrl;
  const displayName = title || extractDocumentDisplayName(fileUrl);
  const isPdf = isPdfDocumentUrl(fileUrl) || isPdfDocumentUrl(displayUrl);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75"
      onClick={onClose}
    >
      <div
        className="relative bg-[var(--background)] border border-[var(--border)] rounded-xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-4 bg-[var(--surface)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className="text-sm font-semibold truncate">{displayName}</h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={displayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--card)] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open in New Tab</span>
            </a>
            <button
              type="button"
              aria-label="Close document viewer"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--background)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-[420px] max-h-[calc(88vh-64px)] overflow-auto bg-[var(--card)] flex items-center justify-center p-4">
          {resolving ? (
            <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading document preview...</span>
            </div>
          ) : isPdf ? (
            <iframe
              src={displayUrl}
              title={displayName}
              className="w-full h-[72vh] rounded-lg border border-[var(--border)] bg-white"
            />
          ) : (
            <div className="relative w-full h-[72vh] flex items-center justify-center">
              <Image
                src={displayUrl}
                alt={displayName}
                fill
                unoptimized
                className="object-contain"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
