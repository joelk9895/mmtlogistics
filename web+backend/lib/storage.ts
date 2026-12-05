import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const ALLOWED_STORAGE_FOLDERS = [
  'drivers/photos',
  'drivers/medical',
  'drivers/documents',
  'vehicles/photos',
  'vehicles/documents',
  'customers/contracts',
  'customers/logos',
  'orders/attachments',
  'orders/proofs',
  'orders/signatures',
  'expenses/receipts',
  'maintenance/photos',
  'general',
] as const;

export type StorageFolder = (typeof ALLOWED_STORAGE_FOLDERS)[number];

export const MAX_PRESIGN_UPLOAD_BYTES = 15 * 1024 * 1024;
export const MAX_PROXY_UPLOAD_BYTES = 4.5 * 1024 * 1024;
export const CLIENT_COMPRESSION_MIN_BYTES = 80 * 1024;
export const PRESIGN_UPLOAD_EXPIRY_SECONDS = 600;
export const PRESIGN_READ_EXPIRY_SECONDS = 3600;
export const PRESIGN_READ_CACHE_TTL_MS = 45 * 60 * 1000;
export const MAX_PRESIGN_CACHE_ENTRIES = 500;

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
] as const;

const COMPRESSIBLE_RASTER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

const MIME_TYPE_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
};

export interface CompressionPolicy {
  shouldCompress: boolean;
  maxDimension: number;
  quality: number;
  outputMimeType: 'image/webp' | 'image/jpeg';
}

const UNCOMPRESSED_POLICY: CompressionPolicy = {
  shouldCompress: false,
  maxDimension: 0,
  quality: 1,
  outputMimeType: 'image/jpeg',
};

export const STORAGE_COMPRESSION_POLICIES: Record<StorageFolder, CompressionPolicy> = {
  'drivers/documents': UNCOMPRESSED_POLICY,
  'drivers/medical': UNCOMPRESSED_POLICY,
  'vehicles/documents': UNCOMPRESSED_POLICY,
  'customers/contracts': UNCOMPRESSED_POLICY,
  'orders/signatures': UNCOMPRESSED_POLICY,
  general: UNCOMPRESSED_POLICY,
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

export interface StorageConfig {
  bucket: string | null;
  region: string;
  accessKeyId: string | null;
  secretAccessKey: string | null;
  sessionToken: string | null;
  endpoint: string | null;
  forcePathStyle: boolean;
  keyPrefix: string | null;
}

export interface StorageClientAdapter {
  putObject: (params: { key: string; body: Buffer; contentType: string }) => Promise<void>;
  presignPut: (params: { key: string; contentType: string; expiresInSeconds: number }) => Promise<string>;
  presignGet: (params: { key: string; expiresInSeconds: number }) => Promise<string>;
}

interface CachedPresignedUrlEntry {
  url: string;
  expiresAt: number;
  credentialSignature: string;
}

const presignedReadUrlCache = new Map<string, CachedPresignedUrlEntry>();
let cachedS3ClientSignature: string | null = null;
let cachedS3ClientInstance: S3Client | null = null;

export function getStorageConfig(): StorageConfig {
  const bucket = process.env.S3_BUCKET?.trim() || process.env.BUCKET_NAME?.trim() || null;
  const region =
    process.env.S3_REGION?.trim() ||
    process.env.BUCKET_REGION?.trim() ||
    process.env.AWS_REGION?.trim() ||
    'us-east-1';
  const explicitAccessKeyId = process.env.S3_ACCESS_KEY_ID?.trim() || null;
  const explicitSecretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim() || null;
  const hasExplicitS3Pair = Boolean(explicitAccessKeyId && explicitSecretAccessKey);
  const accessKeyId = hasExplicitS3Pair
    ? explicitAccessKeyId
    : process.env.AWS_ACCESS_KEY_ID?.trim() || null;
  const secretAccessKey = hasExplicitS3Pair
    ? explicitSecretAccessKey
    : process.env.AWS_SECRET_ACCESS_KEY?.trim() || null;
  const sessionToken = hasExplicitS3Pair
    ? process.env.S3_SESSION_TOKEN?.trim() || null
    : process.env.AWS_SESSION_TOKEN?.trim() || null;
  const endpoint = process.env.S3_ENDPOINT?.trim() || null;
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE?.trim().toLowerCase() === 'true';
  const rawPrefix = process.env.S3_KEY_PREFIX?.trim().replace(/^\/+|\/+$/g, '') || null;

  return {
    bucket,
    region,
    accessKeyId,
    secretAccessKey,
    sessionToken,
    endpoint,
    forcePathStyle,
    keyPrefix: rawPrefix,
  };
}

export function isS3Configured(): boolean {
  return Boolean(getStorageConfig().bucket);
}

export function normalizeStorageFolder(folder?: string | null): StorageFolder {
  if (!folder) {
    return 'general';
  }
  const normalized = folder.trim().toLowerCase();
  if (ALLOWED_STORAGE_FOLDERS.includes(normalized as StorageFolder)) {
    return normalized as StorageFolder;
  }
  return 'general';
}

export function normalizeMimeType(mimeType?: string | null, filename?: string): string {
  const cleaned = mimeType?.split(';')[0]?.trim().toLowerCase() || '';
  if (cleaned === 'image/jpg') {
    return 'image/jpeg';
  }
  if (cleaned && ALLOWED_UPLOAD_MIME_TYPES.includes(cleaned as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
    return cleaned;
  }
  if (filename) {
    const extension = extname(filename).toLowerCase();
    return MIME_TYPE_BY_EXTENSION[extension] || cleaned;
  }
  return cleaned;
}

export function getCompressionPolicyForFolder(
  folder: StorageFolder,
  contentType: string
): CompressionPolicy {
  const normalizedType = normalizeMimeType(contentType);
  if (!COMPRESSIBLE_RASTER_MIME_TYPES.has(normalizedType)) {
    return UNCOMPRESSED_POLICY;
  }
  return STORAGE_COMPRESSION_POLICIES[folder];
}

export function validateUploadFile(params: {
  filename: string;
  contentType?: string | null;
  sizeBytes: number;
  maxBytes?: number;
}): { ok: true; normalizedMimeType: string } | { ok: false; error: string } {
  const maxAllowedBytes = params.maxBytes ?? MAX_PRESIGN_UPLOAD_BYTES;
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }
  if (params.sizeBytes > maxAllowedBytes) {
    const limitMb = (maxAllowedBytes / (1024 * 1024)).toFixed(1);
    return { ok: false, error: `File exceeds the ${limitMb} MB size limit.` };
  }

  const normalizedMimeType = normalizeMimeType(params.contentType, params.filename);
  if (
    !ALLOWED_UPLOAD_MIME_TYPES.includes(
      normalizedMimeType as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number]
    )
  ) {
    return {
      ok: false,
      error: 'Unsupported file type. Allowed formats: JPEG, PNG, WebP, GIF, and PDF.',
    };
  }

  return { ok: true, normalizedMimeType };
}

function sanitizeBaseName(filename: string): string {
  const withoutExtension = filename.replace(/\.[^/.]+$/, '');
  const slug = withoutExtension
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'file';
}

export function buildStorageObjectKey(
  folder: StorageFolder,
  filename: string,
  contentType: string,
  now = new Date(),
  uniqueId = randomUUID()
): string {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const safeBase = sanitizeBaseName(filename);
  const normalizedMime = normalizeMimeType(contentType, filename);
  const extension = EXTENSION_BY_MIME_TYPE[normalizedMime] || extname(filename).toLowerCase() || '.bin';
  const shortId = uniqueId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'obj';
  const prefix = getStorageConfig().keyPrefix;
  const keyBody = `${folder}/${year}/${month}/${shortId}-${safeBase}${extension}`;
  return prefix ? `${prefix}/${keyBody}` : keyBody;
}

export function isSafeStorageKey(key: string): boolean {
  if (!key || key.length > 512) {
    return false;
  }
  if (key.startsWith('/') || key.includes('\\') || key.includes('\0')) {
    return false;
  }
  const segments = key.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return false;
  }
  return /^[a-zA-Z0-9._/-]+$/.test(key);
}

export function toCanonicalStorageUrl(key: string): string {
  return `/api/storage?key=${encodeURIComponent(key)}`;
}

export function extractStorageKey(value?: string | null): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed.includes('/api/storage')) {
    return null;
  }
  try {
    const parsedUrl = trimmed.startsWith('/')
      ? new URL(trimmed, 'http://localhost')
      : new URL(trimmed);
    if (parsedUrl.pathname !== '/api/storage') {
      return null;
    }
    const rawKey = parsedUrl.searchParams.get('key');
    if (!rawKey || !isSafeStorageKey(rawKey)) {
      return null;
    }
    return rawKey;
  } catch {
    return null;
  }
}

export function isLocalUploadsPath(value?: string | null): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed.startsWith('/uploads/')) {
    return null;
  }
  const relativeKey = trimmed.slice('/uploads/'.length);
  return isSafeStorageKey(relativeKey) ? relativeKey : null;
}

function getCredentialSignature(config: StorageConfig): string {
  return JSON.stringify([config.accessKeyId, config.sessionToken]);
}

function getS3Client(config: StorageConfig): S3Client {
  const signature = JSON.stringify([
    config.region,
    config.endpoint,
    config.forcePathStyle,
    config.accessKeyId,
    config.secretAccessKey,
    config.sessionToken,
  ]);
  if (cachedS3ClientInstance && cachedS3ClientSignature === signature) {
    return cachedS3ClientInstance;
  }

  const clientConfig: S3ClientConfig = {
    region: config.region,
    forcePathStyle: config.forcePathStyle,
  };
  if (config.endpoint) {
    clientConfig.endpoint = config.endpoint;
  }
  if (config.accessKeyId && config.secretAccessKey) {
    clientConfig.credentials = {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      ...(config.sessionToken ? { sessionToken: config.sessionToken } : {}),
    };
  }

  cachedS3ClientInstance = new S3Client(clientConfig);
  cachedS3ClientSignature = signature;
  return cachedS3ClientInstance;
}

function createDefaultS3Adapter(config: StorageConfig): StorageClientAdapter {
  const client = getS3Client(config);
  const bucket = config.bucket || '';

  return {
    async putObject({ key, body, contentType }) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        })
      );
    },
    async presignPut({ key, contentType, expiresInSeconds }) {
      return getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
        }),
        { expiresIn: expiresInSeconds }
      );
    },
    async presignGet({ key, expiresInSeconds }) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
        { expiresIn: expiresInSeconds }
      );
    },
  };
}

export async function compressRasterImageBufferIfEligible(
  inputBuffer: Buffer,
  contentType: string,
  folder: StorageFolder
): Promise<{ buffer: Buffer; contentType: string; wasCompressed: boolean }> {
  const normalizedMime = normalizeMimeType(contentType);
  const policy = getCompressionPolicyForFolder(folder, normalizedMime);

  if (!policy.shouldCompress || inputBuffer.byteLength < CLIENT_COMPRESSION_MIN_BYTES) {
    return { buffer: inputBuffer, contentType: normalizedMime, wasCompressed: false };
  }

  try {
    const sharpModule = await import('sharp');
    const sharpFactory = sharpModule.default;
    const qualityPercent = Math.round(policy.quality * 100);
    const pipeline = sharpFactory(inputBuffer, { failOn: 'none' }).rotate().resize({
      width: policy.maxDimension,
      height: policy.maxDimension,
      fit: 'inside',
      withoutEnlargement: true,
    });

    const convertedBuffer =
      policy.outputMimeType === 'image/webp'
        ? await pipeline.webp({ quality: qualityPercent }).toBuffer()
        : await pipeline.jpeg({ quality: qualityPercent, mozjpeg: true }).toBuffer();

    if (convertedBuffer.byteLength >= inputBuffer.byteLength) {
      return { buffer: inputBuffer, contentType: normalizedMime, wasCompressed: false };
    }

    return {
      buffer: convertedBuffer,
      contentType: policy.outputMimeType,
      wasCompressed: true,
    };
  } catch {
    return { buffer: inputBuffer, contentType: normalizedMime, wasCompressed: false };
  }
}

export function getLocalUploadsRoot(): string {
  return resolve(process.cwd(), 'public', 'uploads');
}

export async function writeLocalFallbackObject(key: string, body: Buffer): Promise<void> {
  if (!isSafeStorageKey(key)) {
    throw new Error('Invalid storage key');
  }
  const uploadsRoot = getLocalUploadsRoot();
  const targetPath = resolve(uploadsRoot, key);
  if (!targetPath.startsWith(`${uploadsRoot}/`) && targetPath !== uploadsRoot) {
    throw new Error('Storage path outside uploads directory');
  }
  await mkdir(dirname(targetPath), { recursive: true });
  await writeFile(targetPath, body);
}

export async function readLocalFallbackObject(
  key: string
): Promise<{ body: Buffer; contentType: string } | null> {
  if (!isSafeStorageKey(key)) {
    return null;
  }
  const uploadsRoot = getLocalUploadsRoot();
  const targetPath = resolve(uploadsRoot, key);
  if (!targetPath.startsWith(`${uploadsRoot}/`)) {
    return null;
  }
  try {
    const body = await readFile(targetPath);
    const contentType = normalizeMimeType(null, key) || 'application/octet-stream';
    return { body, contentType };
  } catch {
    return null;
  }
}

export async function uploadObjectToStorage(
  params: {
    filename: string;
    contentType: string;
    body: Buffer;
    folder?: string | null;
  },
  adapterOverride?: StorageClientAdapter
): Promise<{ url: string; key: string; provider: 's3' | 'local'; wasCompressed: boolean; contentType: string }> {
  const folder = normalizeStorageFolder(params.folder);
  const processed = await compressRasterImageBufferIfEligible(
    params.body,
    params.contentType,
    folder
  );
  const key = buildStorageObjectKey(folder, params.filename, processed.contentType);
  const config = getStorageConfig();

  if (adapterOverride || config.bucket) {
    const adapter = adapterOverride ?? createDefaultS3Adapter(config);
    await adapter.putObject({
      key,
      body: processed.buffer,
      contentType: processed.contentType,
    });
    return {
      url: toCanonicalStorageUrl(key),
      key,
      provider: 's3',
      wasCompressed: processed.wasCompressed,
      contentType: processed.contentType,
    };
  }

  await writeLocalFallbackObject(key, processed.buffer);
  return {
    url: toCanonicalStorageUrl(key),
    key,
    provider: 'local',
    wasCompressed: processed.wasCompressed,
    contentType: processed.contentType,
  };
}

export async function createPresignedUploadTarget(
  params: {
    filename: string;
    contentType: string;
    sizeBytes: number;
    folder?: string | null;
  },
  adapterOverride?: StorageClientAdapter
): Promise<{
  mode: 's3' | 'local';
  uploadUrl: string;
  method: 'PUT' | 'POST';
  headers: Record<string, string>;
  key: string;
  url: string;
}> {
  const folder = normalizeStorageFolder(params.folder);
  const key = buildStorageObjectKey(folder, params.filename, params.contentType);
  const canonicalUrl = toCanonicalStorageUrl(key);
  const config = getStorageConfig();

  if (adapterOverride || config.bucket) {
    const adapter = adapterOverride ?? createDefaultS3Adapter(config);
    const uploadUrl = await adapter.presignPut({
      key,
      contentType: params.contentType,
      expiresInSeconds: PRESIGN_UPLOAD_EXPIRY_SECONDS,
    });
    return {
      mode: 's3',
      uploadUrl,
      method: 'PUT',
      headers: {
        'Content-Type': params.contentType,
      },
      key,
      url: canonicalUrl,
    };
  }

  return {
    mode: 'local',
    uploadUrl: '/api/upload',
    method: 'POST',
    headers: {},
    key,
    url: canonicalUrl,
  };
}

export async function createPresignedReadUrl(
  key: string,
  adapterOverride?: StorageClientAdapter,
  now = Date.now()
): Promise<string> {
  if (!isSafeStorageKey(key)) {
    throw new Error('Invalid storage key');
  }

  const config = getStorageConfig();
  const credentialSignature = adapterOverride ? 'override' : getCredentialSignature(config);
  const cached = presignedReadUrlCache.get(key);
  if (cached && now < cached.expiresAt && cached.credentialSignature === credentialSignature) {
    presignedReadUrlCache.delete(key);
    presignedReadUrlCache.set(key, cached);
    return cached.url;
  }

  if (!adapterOverride && !config.bucket) {
    return join('/uploads', key);
  }

  const adapter = adapterOverride ?? createDefaultS3Adapter(config);
  const signedUrl = await adapter.presignGet({
    key,
    expiresInSeconds: PRESIGN_READ_EXPIRY_SECONDS,
  });

  while (presignedReadUrlCache.size >= MAX_PRESIGN_CACHE_ENTRIES) {
    const oldestKey = presignedReadUrlCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    presignedReadUrlCache.delete(oldestKey);
  }

  presignedReadUrlCache.set(key, {
    url: signedUrl,
    expiresAt: now + PRESIGN_READ_CACHE_TTL_MS,
    credentialSignature,
  });

  return signedUrl;
}

export function clearPresignedReadCache(): void {
  presignedReadUrlCache.clear();
}
