import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, { alias: { '@': webRoot } });

const apiCache = jiti(path.join(webRoot, 'lib/api-cache.ts')) as typeof import('@/lib/api-cache');
const apiResponse = jiti(path.join(webRoot, 'lib/api-response.ts')) as typeof import('@/lib/api-response');

describe('lib/api-response', () => {
  beforeEach(() => {
    apiCache.clearApiCache();
  });

  it('computes consistent weak ETags and matches If-None-Match headers', () => {
    const etag = apiResponse.computeWeakEtag('{"ok":true}');

    assert.ok(etag.startsWith('W/"v2-'));
    assert.equal(apiResponse.matchesIfNoneMatch(null, etag), false);
    assert.equal(apiResponse.matchesIfNoneMatch('  ', etag), false);
    assert.equal(apiResponse.matchesIfNoneMatch('*', etag), true);
    assert.equal(apiResponse.matchesIfNoneMatch(etag, etag), true);
    assert.equal(apiResponse.matchesIfNoneMatch(`"other", ${etag.slice(2)}`, etag), true);
    assert.equal(apiResponse.matchesIfNoneMatch('"mismatch"', etag), false);
    assert.equal(apiResponse.matchesIfNoneMatch('W/"legacyUnversionedDigest"', etag), false);
  });

  it('formats private Cache-Control directives and returns plain JSON without forbidden Content-Encoding headers', async () => {
    assert.equal(apiResponse.buildCacheControlHeader(undefined), 'no-store');
    assert.equal(apiResponse.buildCacheControlHeader({ noStore: true }), 'no-store');
    assert.equal(
      apiResponse.buildCacheControlHeader({ maxAgeSeconds: 30, staleWhileRevalidateSeconds: 60 }),
      'private, max-age=30, stale-while-revalidate=60'
    );

    const largePayload = {
      items: Array.from({ length: 80 }, (_, index) => ({ id: index, name: `Vehicle-${index}` })),
    };

    const request = new Request('http://localhost:3000/api/vehicles', {
      headers: { 'accept-encoding': 'gzip, br' },
    });
    const response = await apiResponse.createOptimizedJsonResponse(request, largePayload, {
      cacheControl: { maxAgeSeconds: 30 },
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-encoding'), null);
    assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(response.headers.get('vary'), 'Accept-Encoding, Cookie, Authorization');

    const parsedBody = await response.json();
    assert.equal(parsedBody.items.length, 80);
    assert.equal(parsedBody.items[0].name, 'Vehicle-0');
  });

  it('serves MISS, HIT, 304 Not Modified, and invalidation cleanly via respondWithCachedPayload', async () => {
    let loaderCalls = 0;
    const loader = async () => {
      loaderCalls += 1;
      return { count: loaderCalls, label: 'cached-summary' };
    };

    const firstResponse = await apiResponse.respondWithCachedPayload(
      new Request('http://localhost:3000/api/admin/requests/summary', { headers: { 'x-api-cache': '1' } }),
      { tags: ['requests'], ttlSeconds: 20, staleWhileRevalidateSeconds: 40 },
      loader
    );

    assert.equal(firstResponse.status, 200);
    assert.equal(firstResponse.headers.get('x-cache'), 'MISS');
    const firstEtag = firstResponse.headers.get('etag');
    assert.ok(firstEtag);
    assert.deepEqual(await firstResponse.json(), { count: 1, label: 'cached-summary' });

    const secondResponse = await apiResponse.respondWithCachedPayload(
      new Request('http://localhost:3000/api/admin/requests/summary', { headers: { 'x-api-cache': '1' } }),
      { tags: ['requests'], ttlSeconds: 20, staleWhileRevalidateSeconds: 40 },
      loader
    );

    assert.equal(secondResponse.status, 200);
    assert.equal(secondResponse.headers.get('x-cache'), 'HIT');
    assert.equal(loaderCalls, 1);
    assert.deepEqual(await secondResponse.json(), { count: 1, label: 'cached-summary' });

    const notModifiedResponse = await apiResponse.respondWithCachedPayload(
      new Request('http://localhost:3000/api/admin/requests/summary', {
        headers: { 'x-api-cache': '1', 'if-none-match': firstEtag ?? '' },
      }),
      { tags: ['requests'], ttlSeconds: 20 },
      loader
    );

    assert.equal(notModifiedResponse.status, 304);
    assert.equal(notModifiedResponse.headers.get('x-cache'), 'HIT');
    assert.equal(loaderCalls, 1);

    apiCache.invalidateApiCacheTags(['requests']);

    const afterInvalidationResponse = await apiResponse.respondWithCachedPayload(
      new Request('http://localhost:3000/api/admin/requests/summary', { headers: { 'x-api-cache': '1' } }),
      { tags: ['requests'], ttlSeconds: 20 },
      loader
    );

    assert.equal(afterInvalidationResponse.headers.get('x-cache'), 'MISS');
    assert.equal(loaderCalls, 2);
    assert.deepEqual(await afterInvalidationResponse.json(), { count: 2, label: 'cached-summary' });
  });
});
