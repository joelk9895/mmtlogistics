import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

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

  it('selects optimal encoding respecting q-values and explicit opt-outs', () => {
    assert.equal(apiResponse.selectResponseEncoding(null), null);
    assert.equal(apiResponse.selectResponseEncoding('gzip, deflate, br'), 'br');
    assert.equal(apiResponse.selectResponseEncoding('gzip, deflate'), 'gzip');
    assert.equal(apiResponse.selectResponseEncoding('br;q=0.4, gzip;q=0.9'), 'gzip');
    assert.equal(apiResponse.selectResponseEncoding('br;q=0, gzip;q=0'), null);
    assert.equal(apiResponse.selectResponseEncoding('identity'), null);
  });

  it('computes consistent weak ETags and matches If-None-Match headers', () => {
    const etag = apiResponse.computeWeakEtag('{"ok":true}');

    assert.ok(etag.startsWith('W/"'));
    assert.equal(apiResponse.matchesIfNoneMatch(null, etag), false);
    assert.equal(apiResponse.matchesIfNoneMatch('  ', etag), false);
    assert.equal(apiResponse.matchesIfNoneMatch('*', etag), true);
    assert.equal(apiResponse.matchesIfNoneMatch(etag, etag), true);
    assert.equal(apiResponse.matchesIfNoneMatch(`"other", ${etag.slice(2)}`, etag), true);
    assert.equal(apiResponse.matchesIfNoneMatch('"mismatch"', etag), false);
  });

  it('formats private Cache-Control directives and compresses payloads above threshold', async () => {
    assert.equal(apiResponse.buildCacheControlHeader(undefined), 'no-store');
    assert.equal(apiResponse.buildCacheControlHeader({ noStore: true }), 'no-store');
    assert.equal(
      apiResponse.buildCacheControlHeader({ maxAgeSeconds: 30, staleWhileRevalidateSeconds: 60 }),
      'private, max-age=30, stale-while-revalidate=60'
    );

    const largePayload = { items: Array.from({ length: 80 }, (_, index) => ({ id: index, name: `Vehicle-${index}` })) };

    const brotliRequest = new Request('http://localhost:3000/api/vehicles', {
      headers: { 'accept-encoding': 'gzip, br' },
    });
    const brotliResponse = await apiResponse.createOptimizedJsonResponse(brotliRequest, largePayload, {
      cacheControl: { maxAgeSeconds: 30 },
    });
    assert.equal(brotliResponse.status, 200);
    assert.equal(brotliResponse.headers.get('content-encoding'), 'br');
    assert.equal(brotliResponse.headers.get('vary'), 'Accept-Encoding, Cookie, Authorization');
    const decompressedBrotli = JSON.parse(brotliDecompressSync(Buffer.from(await brotliResponse.arrayBuffer())).toString('utf8'));
    assert.equal(decompressedBrotli.items.length, 80);

    const gzipRequest = new Request('http://localhost:3000/api/vehicles', {
      headers: { 'accept-encoding': 'gzip' },
    });
    const gzipResponse = await apiResponse.createOptimizedJsonResponse(gzipRequest, largePayload, {
      cacheControl: { maxAgeSeconds: 30 },
    });
    assert.equal(gzipResponse.headers.get('content-encoding'), 'gzip');
    const decompressedGzip = JSON.parse(gunzipSync(Buffer.from(await gzipResponse.arrayBuffer())).toString('utf8'));
    assert.equal(decompressedGzip.items[0].name, 'Vehicle-0');

    const smallPayload = { ok: true };
    const smallResponse = await apiResponse.createOptimizedJsonResponse(brotliRequest, smallPayload);
    assert.equal(smallResponse.headers.get('content-encoding'), null);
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
