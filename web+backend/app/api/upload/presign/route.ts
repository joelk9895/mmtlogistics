import { NextResponse } from 'next/server';
import { authenticate } from '@/lib/auth';
import { OPERATIONAL_ROLES } from '@/lib/auth-policy';
import {
  createPresignedUploadTarget,
  MAX_PRESIGN_UPLOAD_BYTES,
  normalizeStorageFolder,
  validateUploadFile,
} from '@/lib/storage';

export async function POST(request: Request) {
  const authError = await authenticate(request, OPERATIONAL_ROLES);
  if (authError) {
    return authError;
  }

  try {
    const rawBody: unknown = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid JSON request body' }, { status: 400 });
    }

    const payload = rawBody as Record<string, unknown>;
    const filename = typeof payload.filename === 'string' ? payload.filename.trim() : '';
    const contentType = typeof payload.contentType === 'string' ? payload.contentType.trim() : '';
    const sizeBytes = typeof payload.sizeBytes === 'number' ? payload.sizeBytes : Number(payload.sizeBytes);
    const requestedFolder = typeof payload.folder === 'string' ? payload.folder : null;

    if (!filename) {
      return NextResponse.json({ success: false, error: 'Filename is required' }, { status: 400 });
    }

    const validation = validateUploadFile({
      filename,
      contentType,
      sizeBytes,
      maxBytes: MAX_PRESIGN_UPLOAD_BYTES,
    });

    if (!validation.ok) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
    }

    const folder = normalizeStorageFolder(requestedFolder);
    const presignResult = await createPresignedUploadTarget({
      filename,
      contentType: validation.normalizedMimeType,
      sizeBytes,
      folder,
    });

    return NextResponse.json({
      success: true,
      ...presignResult,
    });
  } catch (error) {
    console.error('Error generating upload URL:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to prepare file upload' },
      { status: 500 }
    );
  }
}
