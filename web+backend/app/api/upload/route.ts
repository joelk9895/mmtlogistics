import { NextResponse } from 'next/server';
import { authenticate } from '@/lib/auth';
import { OPERATIONAL_ROLES } from '@/lib/auth-policy';
import {
  MAX_PROXY_UPLOAD_BYTES,
  normalizeStorageFolder,
  uploadObjectToStorage,
  validateUploadFile,
} from '@/lib/storage';

const MULTIPART_ENVELOPE_ALLOWANCE_BYTES = 256 * 1024;

export async function POST(request: Request) {
  const authError = await authenticate(request, OPERATIONAL_ROLES);
  if (authError) {
    return authError;
  }

  const rawContentLength = request.headers.get('content-length');
  if (rawContentLength) {
    const contentLength = Number(rawContentLength);
    if (Number.isFinite(contentLength) && contentLength > MAX_PROXY_UPLOAD_BYTES + MULTIPART_ENVELOPE_ALLOWANCE_BYTES) {
      return NextResponse.json(
        { success: false, error: 'File exceeds the 4.5 MB server upload limit' },
        { status: 413 }
      );
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid or oversized multipart upload payload' },
      { status: 400 }
    );
  }

  try {
    const fileEntry = formData.get('file');
    const folderEntry = formData.get('folder');
    const file = fileEntry instanceof File ? fileEntry : null;
    const requestedFolder = typeof folderEntry === 'string' ? folderEntry : null;

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file uploaded' }, { status: 400 });
    }

    const validation = validateUploadFile({
      filename: file.name,
      contentType: file.type,
      sizeBytes: file.size,
      maxBytes: MAX_PROXY_UPLOAD_BYTES,
    });

    if (!validation.ok) {
      const status = file.size > MAX_PROXY_UPLOAD_BYTES ? 413 : 400;
      return NextResponse.json({ success: false, error: validation.error }, { status });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const folder = normalizeStorageFolder(requestedFolder);

    const uploaded = await uploadObjectToStorage({
      filename: file.name,
      contentType: validation.normalizedMimeType,
      body: buffer,
      folder,
    });

    return NextResponse.json({
      success: true,
      url: uploaded.url,
      key: uploaded.key,
      provider: uploaded.provider,
      wasCompressed: uploaded.wasCompressed,
    });
  } catch (error) {
    console.error('Error handling upload:', error);
    return NextResponse.json({ success: false, error: 'Failed to upload file' }, { status: 500 });
  }
}
