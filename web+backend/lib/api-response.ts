import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';
import {
  buildApiCacheKey,
  readCachedApiEntry,
  shouldBypassServerCache,
  writeCachedApiEntry,
} from './api-cache';

const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

export const COMPRESSION_THRESHOLD_BYTES = 1024;
export const BROTLI_API_QUALITY = 4;
export const GZIP_API_LEVEL = 6;

export type SupportedEncoding = 'br' | 'gzip';
export type CacheHitStatus = 'HIT' | 'MISS' | 'BYPASS';

export interface ApiCacheControlOptions {
  maxAgeSeconds?: number;
  staleWhileRevalidateSeconds?: number;
  noStore?: boolean;
}

export interface OptimizedResponseOptions {
  status?: number;
  cacheControl?: ApiCacheControlOptions;
  enableEtag?: boolean;
  cacheStatus?: CacheHitStatus;
  precomputedJson?: string;
  precomputedEtag?: string;
}

export interface CachedEndpointOptions {
  tags: string[];
  ttlSeconds: number;
  staleWhileRevalidateSeconds?: number;
  scopeKey?: string;
}

export function computeWeakEtag(serializedJson: string): string {
  const digest = createHash('sha1').update(serializedJson).digest('base64url');
  return `W/"${digest}"`;
}

function parseEncodingQuality(parameters: string[]): number {
  for (const parameter of parameters) {
    const trimmed = parameter.trim().toLowerCase();
    if (!trimmed.startsWith('q=')) {
      continue;
    }
    const parsedQuality = Number(trimmed.slice(2));
    if (Number.isFinite(parsedQuality)) {
      return parsedQuality;
    }
  }
  return 1;
}

export function selectResponseEncoding(acceptEncodingHeader: string | null): SupportedEncoding | null {
  if (!acceptEncodingHeader) {
    return null;
  }

  let brotliQuality = 0;
  let gzipQuality = 0;

  for (const token of acceptEncodingHeader.split(',')) {
    const parts = token.trim().split(';');
    const encodingName = parts[0]?.trim().toLowerCase();
    if (!encodingName) {
      continue;
    }

    const quality = parseEncodingQuality(parts.slice(1));
    if (quality <= 0) {
      continue;
    }

    if (encodingName === 'br' || encodingName === '*') {
      brotliQuality = Math.max(brotliQuality, encodingName === '*' ? quality * 0.5 : quality);
    } else if (encodingName === 'gzip') {
      gzipQuality = Math.max(gzipQuality, quality);
    }
  }

  if (brotliQuality === 0 && gzipQuality === 0) {
    return null;
  }

  if (brotliQuality >= gzipQuality && brotliQuality > 0) {
    return 'br';
  }

  return 'gzip';
}

function normalizeEtagValue(rawTag: string): string {
  const trimmed = rawTag.trim();
  if (trimmed.startsWith('W/')) {
    return trimmed.slice(2).trim();
  }
  return trimmed;
}

export function matchesIfNoneMatch(ifNoneMatchHeader: string | null, currentEtag: string): boolean {
  if (!ifNoneMatchHeader) {
    return false;
  }

  const trimmedHeader = ifNoneMatchHeader.trim();
  if (!trimmedHeader) {
    return false;
  }

  if (trimmedHeader === '*') {
    return true;
  }

  const normalizedCurrent = normalizeEtagValue(currentEtag);
  return trimmedHeader
    .split(',')
    .some((candidate) => normalizeEtagValue(candidate) === normalizedCurrent);
}

export function buildCacheControlHeader(options?: ApiCacheControlOptions): string {
  if (!options || options.noStore) {
    return 'no-store';
  }

  const maxAge = Math.max(0, Math.floor(options.maxAgeSeconds ?? 0));
  const staleWhileRevalidate = Math.max(0, Math.floor(options.staleWhileRevalidateSeconds ?? 0));

  if (staleWhileRevalidate > 0) {
    return `private, max-age=${maxAge}, stale-while-revalidate=${staleWhileRevalidate}`;
  }

  return `private, max-age=${maxAge}`;
}

export async function compressSerializedPayload(
  serializedJson: string,
  encoding: SupportedEncoding
): Promise<Uint8Array<ArrayBuffer>> {
  const sourceBuffer = Buffer.from(serializedJson, 'utf8');

  if (encoding === 'br') {
    const compressed = await brotliCompressAsync(sourceBuffer, {
      params: {
        [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
        [zlibConstants.BROTLI_PARAM_QUALITY]: BROTLI_API_QUALITY,
      },
    });
    const payloadBytes = new Uint8Array(compressed.byteLength);
    payloadBytes.set(compressed);
    return payloadBytes;
  }

  const compressed = await gzipAsync(sourceBuffer, { level: GZIP_API_LEVEL });
  const payloadBytes = new Uint8Array(compressed.byteLength);
  payloadBytes.set(compressed);
  return payloadBytes;
}

export async function createOptimizedJsonResponse(
  request: Request,
  payload: unknown,
  options: OptimizedResponseOptions = {}
): Promise<Response> {
  const status = options.status ?? 200;
  const serializedJson = options.precomputedJson ?? JSON.stringify(payload);
  const etagEnabled = options.enableEtag ?? status === 200;
  const etag = etagEnabled ? options.precomputedEtag ?? computeWeakEtag(serializedJson) : null;

  const headers = new Headers();
  headers.set('Cache-Control', buildCacheControlHeader(options.cacheControl));
  headers.set('Vary', 'Accept-Encoding, Cookie, Authorization');

  if (etag) {
    headers.set('ETag', etag);
  }

  if (options.cacheStatus) {
    headers.set('X-Cache', options.cacheStatus);
  }

  if (status === 200 && etag && matchesIfNoneMatch(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers });
  }

  headers.set('Content-Type', 'application/json; charset=utf-8');

  const byteLength = Buffer.byteLength(serializedJson, 'utf8');
  const selectedEncoding =
    byteLength >= COMPRESSION_THRESHOLD_BYTES
      ? selectResponseEncoding(request.headers.get('accept-encoding'))
      : null;

  if (selectedEncoding) {
    const compressedBytes = await compressSerializedPayload(serializedJson, selectedEncoding);
    headers.set('Content-Encoding', selectedEncoding);
    headers.set('Content-Length', String(compressedBytes.byteLength));
    return new Response(compressedBytes, { status, headers });
  }

  return new Response(serializedJson, { status, headers });
}

export async function respondWithCachedPayload<PayloadType>(
  request: Request,
  options: CachedEndpointOptions,
  loadPayload: () => Promise<PayloadType | Response>
): Promise<Response> {
  const cacheKey = buildApiCacheKey(request.url, options.scopeKey ?? 'shared');
  const bypassCache = shouldBypassServerCache(request);

  if (!bypassCache) {
    const cachedEntry = readCachedApiEntry(cacheKey);
    if (cachedEntry) {
      return createOptimizedJsonResponse(request, null, {
        status: 200,
        precomputedJson: cachedEntry.serializedPayload,
        precomputedEtag: cachedEntry.etag,
        enableEtag: true,
        cacheStatus: 'HIT',
        cacheControl: {
          maxAgeSeconds: options.ttlSeconds,
          staleWhileRevalidateSeconds: options.staleWhileRevalidateSeconds,
        },
      });
    }
  }

  const payload = await loadPayload();
  if (payload instanceof Response) {
    return payload;
  }

  const serializedPayload = JSON.stringify(payload);
  const etag = computeWeakEtag(serializedPayload);

  if (!bypassCache && options.ttlSeconds > 0) {
    writeCachedApiEntry(
      cacheKey,
      {
        serializedPayload,
        etag,
        tags: options.tags,
      },
      options.ttlSeconds
    );
  }

  return createOptimizedJsonResponse(request, payload, {
    status: 200,
    precomputedJson: serializedPayload,
    precomputedEtag: etag,
    enableEtag: true,
    cacheStatus: bypassCache ? 'BYPASS' : 'MISS',
    cacheControl: {
      maxAgeSeconds: options.ttlSeconds,
      staleWhileRevalidateSeconds: options.staleWhileRevalidateSeconds,
    },
  });
}
