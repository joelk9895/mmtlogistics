import { NextResponse } from 'next/server';
import { authenticate } from '@/lib/auth';
import { OPERATIONAL_ROLES } from '@/lib/auth-policy';
import {
  createPresignedReadUrl,
  isSafeStorageKey,
  isS3Configured,
  readLocalFallbackObject,
} from '@/lib/storage';

export async function GET(request: Request) {
  const authError = await authenticate(request, OPERATIONAL_ROLES);
  if (authError) {
    return authError;
  }

  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key')?.trim() || '';
    const mode = searchParams.get('mode')?.trim() || '';

    if (!isSafeStorageKey(key)) {
      return NextResponse.json({ error: 'Invalid or missing storage key' }, { status: 400 });
    }

    if (isS3Configured()) {
      const presignedUrl = await createPresignedReadUrl(key);
      if (mode === 'url') {
        return NextResponse.json(
          { url: presignedUrl },
          {
            headers: {
              'Cache-Control': 'private, max-age=300',
              Vary: 'Cookie, Authorization',
            },
          }
        );
      }

      return NextResponse.redirect(presignedUrl, {
        status: 302,
        headers: {
          'Cache-Control': 'private, max-age=300',
          Vary: 'Cookie, Authorization',
        },
      });
    }

    if (mode === 'url') {
      return NextResponse.json(
        { url: `/uploads/${key}` },
        {
          headers: {
            'Cache-Control': 'private, max-age=300',
            Vary: 'Cookie, Authorization',
          },
        }
      );
    }

    const localFile = await readLocalFallbackObject(key);
    if (!localFile) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const responseBytes = new Uint8Array(localFile.body.byteLength);
    responseBytes.set(localFile.body);

    return new NextResponse(responseBytes, {
      status: 200,
      headers: {
        'Content-Type': localFile.contentType,
        'Cache-Control': 'private, max-age=31536000',
        Vary: 'Cookie, Authorization',
      },
    });
  } catch (error) {
    console.error('Error reading stored file:', error);
    return NextResponse.json({ error: 'Failed to retrieve file' }, { status: 500 });
  }
}
