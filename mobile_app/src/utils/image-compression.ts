import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

export interface MobileCompressionPolicy {
  shouldCompress: boolean;
  maxDimension: number;
  quality: number;
}

const UNCOMPRESSED_MOBILE_POLICY: MobileCompressionPolicy = {
  shouldCompress: false,
  maxDimension: 0,
  quality: 1,
};

const MOBILE_COMPRESSION_POLICIES: Record<string, MobileCompressionPolicy> = {
  'drivers/photos': { shouldCompress: true, maxDimension: 800, quality: 0.75 },
  'vehicles/photos': { shouldCompress: true, maxDimension: 1280, quality: 0.75 },
  'customers/logos': { shouldCompress: true, maxDimension: 800, quality: 0.8 },
  'expenses/receipts': { shouldCompress: true, maxDimension: 1600, quality: 0.75 },
  'maintenance/photos': { shouldCompress: true, maxDimension: 1440, quality: 0.72 },
  'orders/proofs': { shouldCompress: true, maxDimension: 1440, quality: 0.75 },
  'orders/attachments': { shouldCompress: true, maxDimension: 1600, quality: 0.75 },
};

const COMPRESSIBLE_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const HEIC_MIME_TYPES = new Set(['image/heic', 'image/heif']);
const HEIC_EXTENSION_PATTERN = /\.(heic|heif)$/i;
const GENERIC_MIME_TYPES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.pdf': 'application/pdf',
};

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'application/pdf': '.pdf',
};

export function inferUploadMimeType(fileName?: string | null, mimeType?: string | null): string {
  const cleanedMime = mimeType?.split(';')[0]?.trim().toLowerCase() || '';
  if (cleanedMime === 'image/jpg') {
    return 'image/jpeg';
  }
  if (!GENERIC_MIME_TYPES.has(cleanedMime) && EXTENSION_BY_MIME[cleanedMime]) {
    return cleanedMime;
  }

  const trimmedName = fileName?.trim().toLowerCase() || '';
  const dotIndex = trimmedName.lastIndexOf('.');
  if (dotIndex >= 0) {
    const extension = trimmedName.slice(dotIndex);
    if (MIME_BY_EXTENSION[extension]) {
      return MIME_BY_EXTENSION[extension];
    }
  }

  return cleanedMime || 'application/octet-stream';
}

export function ensureUploadFileExtension(fileName: string, mimeType: string): string {
  const normalizedMime = inferUploadMimeType(fileName, mimeType);
  if (/\.[a-z0-9]{2,5}$/i.test(fileName)) {
    return fileName;
  }
  const extension = EXTENSION_BY_MIME[normalizedMime] || '.jpg';
  return `${fileName || 'upload'}${extension}`;
}

export function isHeicImage(mimeType: string, fileName?: string | null): boolean {
  const normalizedMime = mimeType.trim().toLowerCase();
  if (HEIC_MIME_TYPES.has(normalizedMime)) {
    return true;
  }
  return Boolean(fileName && HEIC_EXTENSION_PATTERN.test(fileName.trim()));
}

export function getMobileCompressionPolicy(folder: string, mimeType: string): MobileCompressionPolicy {
  const normalizedMime = inferUploadMimeType(undefined, mimeType);
  if (!COMPRESSIBLE_IMAGE_MIME_TYPES.has(normalizedMime)) {
    return UNCOMPRESSED_MOBILE_POLICY;
  }
  return MOBILE_COMPRESSION_POLICIES[folder] ?? UNCOMPRESSED_MOBILE_POLICY;
}

export async function compressImageForFolder(
  fileUri: string,
  mimeType: string,
  folder: string,
  fileName?: string
): Promise<{ uri: string; mimeType: string; fileName: string; wasCompressed: boolean }> {
  const rawName = fileName || fileUri.split('/').pop() || 'upload.jpg';
  const resolvedMime = inferUploadMimeType(rawName, mimeType);
  const resolvedName = ensureUploadFileExtension(rawName, resolvedMime);
  const policy = getMobileCompressionPolicy(folder, resolvedMime);
  const requiresHeicConversion = isHeicImage(resolvedMime, resolvedName);

  if (!policy.shouldCompress && !requiresHeicConversion) {
    return {
      uri: fileUri,
      mimeType: resolvedMime,
      fileName: resolvedName,
      wasCompressed: false,
    };
  }

  try {
    const actions = policy.shouldCompress ? [{ resize: { width: policy.maxDimension } }] : [];
    const quality = policy.shouldCompress ? policy.quality : 0.92;
    const manipulated = await manipulateAsync(fileUri, actions, {
      compress: quality,
      format: SaveFormat.JPEG,
    });
    const jpegName = `${resolvedName.replace(/\.[^/.]+$/, '') || 'upload'}.jpg`;
    return {
      uri: manipulated.uri,
      mimeType: 'image/jpeg',
      fileName: jpegName,
      wasCompressed: policy.shouldCompress,
    };
  } catch {
    return {
      uri: fileUri,
      mimeType: resolvedMime,
      fileName: resolvedName,
      wasCompressed: false,
    };
  }
}
