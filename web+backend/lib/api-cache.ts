export const DEFAULT_CACHE_MAX_ENTRIES = 250;

export const CACHE_TAG_STATS = 'stats';
export const CACHE_TAG_ORDERS = 'orders';
export const CACHE_TAG_DRIVERS = 'drivers';
export const CACHE_TAG_VEHICLES = 'vehicles';
export const CACHE_TAG_CATEGORIES = 'categories';
export const CACHE_TAG_CUSTOMERS = 'customers';
export const CACHE_TAG_VENDORS = 'vendors';
export const CACHE_TAG_REQUESTS = 'requests';
export const CACHE_TAG_MAINTENANCE = 'maintenance';
export const CACHE_TAG_EXPENSES = 'expenses';
export const CACHE_TAG_SETTINGS = 'settings';
export const CACHE_TAG_DRIVER_ALL = 'driver-all';

export function buildDriverCacheTag(driverId: string): string {
  return `driver:${driverId}`;
}

export interface CachedApiEntry {
  serializedPayload: string;
  etag: string;
  expiresAt: number;
  tags: string[];
}

const apiCacheStore = new Map<string, CachedApiEntry>();

export function buildApiCacheKey(requestUrl: string, scopeKey = 'shared'): string {
  try {
    const parsedUrl = new URL(requestUrl);
    const entries = Array.from(parsedUrl.searchParams.entries()).sort(([keyA, valueA], [keyB, valueB]) => {
      if (keyA === keyB) {
        return valueA.localeCompare(valueB);
      }
      return keyA.localeCompare(keyB);
    });
    const sortedSearch = new URLSearchParams(entries).toString();
    const normalizedPath = sortedSearch ? `${parsedUrl.pathname}?${sortedSearch}` : parsedUrl.pathname;
    return `${scopeKey}::${normalizedPath}`;
  } catch {
    return `${scopeKey}::${requestUrl}`;
  }
}

export function shouldBypassServerCache(request: Request): boolean {
  const cacheControlHeader = request.headers.get('cache-control')?.toLowerCase() || '';
  const pragmaHeader = request.headers.get('pragma')?.toLowerCase() || '';

  if (cacheControlHeader.includes('no-cache') || cacheControlHeader.includes('no-store')) {
    return true;
  }

  if (pragmaHeader.includes('no-cache')) {
    return true;
  }

  const isNodeTestRunner = Boolean(process.env.NODE_TEST_CONTEXT);
  if (isNodeTestRunner && request.headers.get('x-api-cache') !== '1') {
    return true;
  }

  return false;
}

export function readCachedApiEntry(cacheKey: string, now = Date.now()): CachedApiEntry | null {
  const existing = apiCacheStore.get(cacheKey);
  if (!existing) {
    return null;
  }

  if (now >= existing.expiresAt) {
    apiCacheStore.delete(cacheKey);
    return null;
  }

  apiCacheStore.delete(cacheKey);
  apiCacheStore.set(cacheKey, existing);
  return existing;
}

export function writeCachedApiEntry(
  cacheKey: string,
  entry: Omit<CachedApiEntry, 'expiresAt'>,
  ttlSeconds: number,
  now = Date.now(),
  maxEntries = DEFAULT_CACHE_MAX_ENTRIES
): CachedApiEntry | null {
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    return null;
  }

  if (apiCacheStore.has(cacheKey)) {
    apiCacheStore.delete(cacheKey);
  }

  while (apiCacheStore.size >= Math.max(1, maxEntries)) {
    const oldestKey = apiCacheStore.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    apiCacheStore.delete(oldestKey);
  }

  const storedEntry: CachedApiEntry = {
    serializedPayload: entry.serializedPayload,
    etag: entry.etag,
    tags: entry.tags,
    expiresAt: now + ttlSeconds * 1000,
  };

  apiCacheStore.set(cacheKey, storedEntry);
  return storedEntry;
}

export function invalidateApiCacheTags(tags: string[]): number {
  if (tags.length === 0) {
    return 0;
  }

  const targetTags = new Set(tags);
  let removedCount = 0;

  for (const [cacheKey, entry] of apiCacheStore.entries()) {
    const hasMatchingTag = entry.tags.some((tag) => targetTags.has(tag));
    if (hasMatchingTag) {
      apiCacheStore.delete(cacheKey);
      removedCount += 1;
    }
  }

  return removedCount;
}

export function clearApiCache(): void {
  apiCacheStore.clear();
}

export function getApiCacheSize(): number {
  return apiCacheStore.size;
}
