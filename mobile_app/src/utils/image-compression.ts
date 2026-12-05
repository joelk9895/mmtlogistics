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

const COMPRESSIBLE_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export function getMobileCompressionPolicy(folder: string, mimeType: string): MobileCompressionPolicy {
  const normalizedMime = mimeType.trim().toLowerCase();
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
  const resolvedName = fileName || fileUri.split('/').pop() || 'upload.jpg';
  const policy = getMobileCompressionPolicy(folder, mimeType);

  if (!policy.shouldCompress) {
    return {
      uri: fileUri,
      mimeType,
      fileName: resolvedName,
      wasCompressed: false,
    };
  }

  try {
    const manipulated = await manipulateAsync(
      fileUri,
      [{ resize: { width: policy.maxDimension } }],
      { compress: policy.quality, format: SaveFormat.JPEG }
    );
    const jpegName = `${resolvedName.replace(/\.[^/.]+$/, '') || 'upload'}.jpg`;
    return {
      uri: manipulated.uri,
      mimeType: 'image/jpeg',
      fileName: jpegName,
      wasCompressed: true,
    };
  } catch {
    return {
      uri: fileUri,
      mimeType,
      fileName: resolvedName,
      wasCompressed: false,
    };
  }
}
