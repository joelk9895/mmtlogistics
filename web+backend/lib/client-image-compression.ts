export const CLIENT_COMPRESSION_THRESHOLD_BYTES = 80 * 1024;

export interface ClientCompressionPolicy {
  shouldCompress: boolean;
  maxDimension: number;
  quality: number;
  outputMimeType: 'image/webp' | 'image/jpeg';
}

const NO_COMPRESSION_POLICY: ClientCompressionPolicy = {
  shouldCompress: false,
  maxDimension: 0,
  quality: 1,
  outputMimeType: 'image/jpeg',
};

const COMPRESSION_BY_FOLDER: Record<string, ClientCompressionPolicy> = {
  'drivers/photos': {
    shouldCompress: true,
    maxDimension: 800,
    quality: 0.75,
    outputMimeType: 'image/webp',
  },
  'vehicles/photos': {
    shouldCompress: true,
    maxDimension: 1280,
    quality: 0.75,
    outputMimeType: 'image/webp',
  },
  'customers/logos': {
    shouldCompress: true,
    maxDimension: 800,
    quality: 0.8,
    outputMimeType: 'image/webp',
  },
  'expenses/receipts': {
    shouldCompress: true,
    maxDimension: 1600,
    quality: 0.75,
    outputMimeType: 'image/jpeg',
  },
  'maintenance/photos': {
    shouldCompress: true,
    maxDimension: 1440,
    quality: 0.72,
    outputMimeType: 'image/jpeg',
  },
  'orders/proofs': {
    shouldCompress: true,
    maxDimension: 1440,
    quality: 0.75,
    outputMimeType: 'image/jpeg',
  },
  'orders/attachments': {
    shouldCompress: true,
    maxDimension: 1600,
    quality: 0.75,
    outputMimeType: 'image/jpeg',
  },
};

const SUPPORTED_RASTER_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export function getClientCompressionPolicy(
  folder: string,
  mimeType: string
): ClientCompressionPolicy {
  const normalizedType = mimeType.trim().toLowerCase();
  if (!SUPPORTED_RASTER_TYPES.has(normalizedType)) {
    return NO_COMPRESSION_POLICY;
  }
  return COMPRESSION_BY_FOLDER[folder] ?? NO_COMPRESSION_POLICY;
}

export function shouldAttemptClientCompression(
  sizeBytes: number,
  mimeType: string,
  folder: string
): boolean {
  if (sizeBytes < CLIENT_COMPRESSION_THRESHOLD_BYTES) {
    return false;
  }
  return getClientCompressionPolicy(folder, mimeType).shouldCompress;
}

export function calculateTargetDimensions(
  width: number,
  height: number,
  maxDimension: number
): { width: number; height: number } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }

  const longestSide = Math.max(width, height);
  if (longestSide <= maxDimension) {
    return { width, height };
  }

  const scale = maxDimension / longestSide;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function buildCompressedFilename(originalName: string, outputMimeType: 'image/webp' | 'image/jpeg'): string {
  const extension = outputMimeType === 'image/webp' ? '.webp' : '.jpg';
  const baseName = originalName.replace(/\.[^/.]+$/, '') || 'upload';
  return `${baseName}${extension}`;
}

export async function compressImageFileForUpload(file: File, folder: string): Promise<File> {
  if (!shouldAttemptClientCompression(file.size, file.type, folder)) {
    return file;
  }

  if (typeof window === 'undefined' || typeof createImageBitmap !== 'function') {
    return file;
  }

  const policy = getClientCompressionPolicy(folder, file.type);

  try {
    const bitmap = await createImageBitmap(file);
    try {
      const targetSize = calculateTargetDimensions(bitmap.width, bitmap.height, policy.maxDimension);
      const canvas = document.createElement('canvas');
      canvas.width = targetSize.width;
      canvas.height = targetSize.height;

      const context = canvas.getContext('2d');
      if (!context) {
        return file;
      }

      context.drawImage(bitmap, 0, 0, targetSize.width, targetSize.height);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, policy.outputMimeType, policy.quality);
      });

      if (!blob || blob.size === 0 || blob.size >= file.size) {
        return file;
      }

      return new File([blob], buildCompressedFilename(file.name, policy.outputMimeType), {
        type: policy.outputMimeType,
      });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}
