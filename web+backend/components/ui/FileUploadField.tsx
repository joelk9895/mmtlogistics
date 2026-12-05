'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { ExternalLink, FileText, Loader2, Upload, X } from 'lucide-react';
import { compressImageFileForUpload } from '@/lib/client-image-compression';
import type { StorageFolder } from '@/lib/storage';

interface UploadTargetResponse {
  success?: boolean;
  error?: string;
  mode?: 's3' | 'local';
  uploadUrl?: string;
  headers?: Record<string, string>;
  url?: string;
}

export async function uploadFileViaHybridStorage(
  file: File,
  folder: StorageFolder
): Promise<{ url: string; wasCompressed: boolean }> {
  const preparedFile = await compressImageFileForUpload(file, folder);
  const wasCompressed = preparedFile.size < file.size;

  const presignResponse = await fetch('/api/upload/presign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: preparedFile.name,
      contentType: preparedFile.type,
      sizeBytes: preparedFile.size,
      folder,
    }),
  });

  if (presignResponse.ok) {
    const presignData = (await presignResponse.json()) as UploadTargetResponse;
    if (presignData.mode === 's3' && presignData.uploadUrl && presignData.url) {
      try {
        const directResponse = await fetch(presignData.uploadUrl, {
          method: 'PUT',
          headers: presignData.headers || { 'Content-Type': preparedFile.type },
          body: preparedFile,
        });
        if (directResponse.ok) {
          return { url: presignData.url, wasCompressed };
        }
      } catch {
      }
    }
  }

  const formData = new FormData();
  formData.append('file', preparedFile);
  formData.append('folder', folder);

  const proxyResponse = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
  });

  const proxyResult = (await proxyResponse.json().catch(() => ({}))) as {
    success?: boolean;
    url?: string;
    error?: string;
    wasCompressed?: boolean;
  };

  if (!proxyResponse.ok || !proxyResult.success || !proxyResult.url) {
    throw new Error(proxyResult.error || 'Failed to upload file');
  }

  return {
    url: proxyResult.url,
    wasCompressed: wasCompressed || Boolean(proxyResult.wasCompressed),
  };
}

export function isPdfStorageReference(url: string): boolean {
  const normalized = url.trim().toLowerCase();
  return normalized.includes('.pdf');
}

interface FileUploadFieldProps {
  value: string;
  onChange: (nextUrl: string) => void;
  folder: StorageFolder;
  accept?: string;
  placeholder?: string;
  buttonLabel?: string;
  allowManualUrl?: boolean;
  compact?: boolean;
}

export function FileUploadField({
  value,
  onChange,
  folder,
  accept = 'image/*,application/pdf',
  placeholder = 'Upload a file or paste URL',
  buttonLabel = 'Upload',
  allowManualUrl = true,
  compact = false,
}: FileUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) {
      return;
    }

    setIsUploading(true);
    setUploadError('');

    try {
      const uploaded = await uploadFileViaHybridStorage(selectedFile, folder);
      onChange(uploaded.url);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed';
      setUploadError(message);
    } finally {
      setIsUploading(false);
    }
  };

  const showImagePreview = Boolean(value) && !isPdfStorageReference(value);

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleFileChange}
        className="hidden"
      />
      <div className="flex items-center gap-2">
        {allowManualUrl ? (
          <input
            type="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-md text-sm text-[var(--foreground)] placeholder:text-[var(--muted)]/50 focus:outline-none focus:border-[var(--foreground)]"
          />
        ) : (
          <div className="flex-1 px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-md text-xs text-[var(--muted)] truncate">
            {value || placeholder}
          </div>
        )}
        <button
          type="button"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--background)] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {isUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          <span>{isUploading ? 'Uploading' : buttonLabel}</span>
        </button>
        {value && (
          <button
            type="button"
            aria-label="Clear uploaded file"
            onClick={() => onChange('')}
            className="shrink-0 p-2 rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {value && !compact && (
        <div className="flex items-center justify-between gap-3 p-2 rounded-md bg-[var(--surface)] border border-[var(--border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {showImagePreview ? (
              <Image
                src={value}
                alt="Uploaded preview"
                width={36}
                height={36}
                unoptimized
                className="w-9 h-9 rounded object-cover border border-[var(--border)] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded bg-[var(--background)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-[var(--muted)]" />
              </div>
            )}
            <span className="text-xs text-[var(--muted)] truncate">
              {isPdfStorageReference(value) ? 'PDF document attached' : 'File attached'}
            </span>
          </div>
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            <span>Open</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}
    </div>
  );
}
