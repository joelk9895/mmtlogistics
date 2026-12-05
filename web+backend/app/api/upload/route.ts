import { NextResponse } from 'next/server';
import { authenticate } from '@/lib/auth';
import { OPERATIONAL_ROLES } from '@/lib/auth-policy';
import {
  MAX_PROXY_UPLOAD_BYTES,
  normalizeStorageFolder,
  uploadObjectToStorage,
  validateUploadFile,
} from '@/lib/storage';

export async function POST(request: Request) {
  const authError = await authenticate(request, OPERATIONAL_ROLES);
  if (authError) {
    return authError;
  }

  try {
    const formData = await request.formData();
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
      return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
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
