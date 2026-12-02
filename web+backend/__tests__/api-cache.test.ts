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

describe('lib/api-cache', () => {
  beforeEach(() => {
    apiCache.clearApiCache();
  });

  it('normalizes query parameter order inside cache keys', () => {
    const firstKey = apiCache.buildApiCacheKey('http://localhost:3000/api/orders?status=PENDING&search=riyadh', 'shared');
    const secondKey = apiCache.buildApiCacheKey('http://localhost:3000/api/orders?search=riyadh&status=PENDING', 'shared');
    const driverKey = apiCache.buildApiCacheKey('http://localhost:3000/api/driver/jobs?status=PENDING', 'user-1');

    assert.equal(firstKey, secondKey);
    assert.equal(firstKey, 'shared::/api/orders?search=riyadh&status=PENDING');
    assert.equal(driverKey, 'user-1::/api/driver/jobs?status=PENDING');
    assert.equal(apiCache.buildApiCacheKey('invalid-relative-path', 'shared'), 'shared::invalid-relative-path');
    assert.equal(apiCache.buildDriverCacheTag('drv-9'), 'driver:drv-9');
  });

  it('stores entries, respects TTL expiration, and evicts oldest entries when full', () => {
    const baseTime = 1_700_000_000_000;

    assert.equal(
      apiCache.writeCachedApiEntry('ignored', { serializedPayload: '{}', etag: 'W/"1"', tags: ['a'] }, 0, baseTime, 2),
      null
    );

    apiCache.writeCachedApiEntry('k1', { serializedPayload: '{"id":1}', etag: 'W/"1"', tags: ['orders'] }, 10, baseTime, 2);
    apiCache.writeCachedApiEntry('k2', { serializedPayload: '{"id":2}', etag: 'W/"2"', tags: ['orders'] }, 10, baseTime, 2);

    assert.equal(apiCache.readCachedApiEntry('k1', baseTime + 1000)?.serializedPayload, '{"id":1}');

    apiCache.writeCachedApiEntry('k3', { serializedPayload: '{"id":3}', etag: 'W/"3"', tags: ['orders'] }, 10, baseTime, 2);

    assert.equal(apiCache.getApiCacheSize(), 2);
    assert.equal(apiCache.readCachedApiEntry('k2', baseTime + 1000), null);
    assert.equal(apiCache.readCachedApiEntry('k1', baseTime + 1000)?.etag, 'W/"1"');
    assert.equal(apiCache.readCachedApiEntry('k1', baseTime + 15000), null);
  });

  it('invalidates only matching cache tags', () => {
    const now = Date.now();
    apiCache.writeCachedApiEntry('orders-key', { serializedPayload: '[]', etag: 'W/"o"', tags: ['orders', 'stats'] }, 30, now);
    apiCache.writeCachedApiEntry('vendors-key', { serializedPayload: '[]', etag: 'W/"v"', tags: ['vendors'] }, 30, now);

    assert.equal(apiCache.invalidateApiCacheTags([]), 0);
    assert.equal(apiCache.invalidateApiCacheTags(['orders']), 1);
    assert.equal(apiCache.readCachedApiEntry('orders-key', now + 100), null);
    assert.equal(apiCache.readCachedApiEntry('vendors-key', now + 100)?.etag, 'W/"v"');
  });

  it('bypasses cache on no-cache headers unless explicitly disabled in test runtime', () => {
    const defaultReq = new Request('http://localhost:3000/api/orders');
    const optInReq = new Request('http://localhost:3000/api/orders', { headers: { 'x-api-cache': '1' } });
    const noCacheReq = new Request('http://localhost:3000/api/orders', {
      headers: { 'x-api-cache': '1', 'cache-control': 'no-cache' },
    });
    const pragmaReq = new Request('http://localhost:3000/api/orders', {
      headers: { 'x-api-cache': '1', pragma: 'no-cache' },
    });

    assert.equal(apiCache.shouldBypassServerCache(defaultReq), true);
    assert.equal(apiCache.shouldBypassServerCache(optInReq), false);
    assert.equal(apiCache.shouldBypassServerCache(noCacheReq), true);
    assert.equal(apiCache.shouldBypassServerCache(pragmaReq), true);
  });
});
