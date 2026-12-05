import { createHash } from 'node:crypto';
import {
  buildApiCacheKey,
  readCachedApiEntry,
  shouldBypassServerCache,
  writeCachedApiEntry,
} from './api-cache';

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

const ETAG_FORMAT_VERSION = 'utf8-v2';

export function computeWeakEtag(serializedJson: string): string {
  const digest = createHash('sha1')
    .update(ETAG_FORMAT_VERSION)
    .update(':')
    .update(serializedJson)
    .digest('base64url');
  return `W/"v2-${digest}"`;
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
