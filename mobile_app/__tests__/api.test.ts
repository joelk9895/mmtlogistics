import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const { secureStoreMap } = mobileJiti('expo-secure-store') as typeof import('./mocks/expo-secure-store');
const { Platform } = mobileJiti('react-native') as typeof import('./mocks/react-native');
const { api } = mobileJiti(path.join(mobileRoot, 'src/services/api.ts')) as typeof import('../src/services/api');

describe('services/api: ApiService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    secureStoreMap.clear();
    Platform.OS = 'ios';
    await api.setToken(null);
    await api.setServerUrl('https://mmtlogistics.amplify.app');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('normalizes trailing slash in setServerUrl and stores in SecureStore', async () => {
    await api.setServerUrl('https://api.example.com/');
    assert.equal(api.getServerUrl(), 'https://api.example.com');
    assert.equal(secureStoreMap.get('driver_server_url'), 'https://api.example.com');
  });

  it('init loads saved non-localhost server URL and token from SecureStore', async () => {
    secureStoreMap.set('driver_server_url', 'https://staging.mmt.sa');
    secureStoreMap.set('driver_auth_token', 'jwt-abc');

    await api.init();
    assert.equal(api.getServerUrl(), 'https://staging.mmt.sa');
    assert.equal(api.getToken(), 'jwt-abc');
    assert.equal(api.isAuthenticated(), true);
  });

  it('init ignores localhost URLs and falls back to default production host', async () => {
    secureStoreMap.set('driver_server_url', 'http://localhost:3000');
    await api.init();
    assert.equal(api.getServerUrl(), 'https://mmtlogistics.amplify.app');
  });

  it('login stores token and attaches Bearer header on subsequent requests; logout clears token', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/api/auth/login')) {
        return new Response(JSON.stringify({ token: 'tok-999', user: { id: 'd1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ orders: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const loginRes = await api.login('driver@mmt.sa', 'secret');
    assert.equal(loginRes.token, 'tok-999');
    assert.equal(api.isAuthenticated(), true);

    await api.getJobs();
    const jobsHeaders = calls[1].init?.headers as Record<string, string>;
    assert.equal(jobsHeaders['Authorization'], 'Bearer tok-999');

    await api.logout();
    assert.equal(api.getToken(), null);
    assert.equal(api.isAuthenticated(), false);
  });

  it('throws descriptive error when API responds with non-OK status', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Invalid credentials' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => api.login('bad@mmt.sa', 'wrong'), /Invalid credentials/);
  });

  it('dispatches all driver, job, expense, document, leave, and vehicle endpoints with expected methods and URLs', async () => {
    const requests: Array<{ url: string; method: string; body?: string }> = [];
    await api.setToken('drv-tok');

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      requests.push({
        url: String(url),
        method: init?.method || 'GET',
        body: typeof init?.body === 'string' ? init.body : undefined,
      });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    await api.getProfile();
    await api.sendLocation({ latitude: 24.7, longitude: 46.6, speed: 60, heading: 90 });
    await api.getJobs('IN_TRANSIT');
    await api.updateJobStatus('ord-1', { status: 'DELIVERED', receiver: 'Tariq' });
    await api.getAllowance();
    await api.getExpenses();
    await api.createExpense({ category: 'FUEL', amount: 250, liters: 100 });
    await api.getDocuments();
    await api.uploadDocument({ docType: 'LICENSE', title: 'Heavy License' });
    await api.getLeaves();
    await api.getScheduleAndLeaves();
    await api.requestLeave({ startDate: '2026-12-01', endDate: '2026-12-03', reason: 'Family' });
    await api.getAssignedVehicle();
    await api.reportVehicleMaintenance({ title: 'Tire puncture', severity: 'HIGH' });
    await api.submitVehicleInspection({
      inspectionType: 'PRE_TRIP',
      checklist: { brakes: 'PASS', tires: 'WARN' },
      overallResult: 'WARN',
    });
    await api.updateVehicleOdometer(15420);

    const endpoints = requests.map((r) => `${r.method} ${r.url.replace('https://mmtlogistics.amplify.app', '')}`);
    assert.deepEqual(endpoints, [
      'GET /api/driver/me',
      'POST /api/driver/location',
      'GET /api/driver/jobs?status=IN_TRANSIT',
      'PATCH /api/driver/jobs/ord-1',
      'GET /api/driver/allowance',
      'GET /api/driver/expenses',
      'POST /api/driver/expenses',
      'GET /api/driver/documents',
      'POST /api/driver/documents',
      'GET /api/driver/leave',
      'GET /api/driver/schedule',
      'POST /api/driver/leave',
      'GET /api/driver/vehicle',
      'POST /api/driver/vehicle/maintenance',
      'POST /api/driver/vehicle/inspection',
      'PATCH /api/driver/vehicle/odometer',
    ]);
  });

  it('uploadFile sends multipart FormData and throws on non-OK response', async () => {
    await api.setToken('drv-tok');
    let lastAuth = '';

    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      lastAuth = headers?.['Authorization'] || '';
      return new Response(JSON.stringify({ url: 'https://cdn.mmt.sa/uploaded.jpg' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const okRes = await api.uploadFile('file:///tmp/photo.jpg', 'photo.jpg', 'image/jpeg');
    assert.equal(okRes.url, 'https://cdn.mmt.sa/uploaded.jpg');
    assert.equal(lastAuth, 'Bearer drv-tok');

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Upload rejected' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => api.uploadFile('file:///tmp/photo.jpg'), /Upload rejected/);
  });

  it('deduplicates concurrent GET requests and aborts timed-out requests cleanly', async () => {
    await api.setToken('drv-tok');
    let fetchCallCount = 0;

    globalThis.fetch = (async () => {
      fetchCallCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return new Response(JSON.stringify({ orders: [{ id: 'ord-1' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const [firstResult, secondResult] = await Promise.all([api.getJobs(), api.getJobs()]);
    assert.equal(fetchCallCount, 1);
    assert.deepEqual(firstResult, secondResult);

    api.setRequestTimeoutMs(20);
    globalThis.fetch = ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortError = new Error('The operation was aborted');
          abortError.name = 'AbortError';
          reject(abortError);
        });
      })) as typeof fetch;

    await assert.rejects(() => api.getExpenses(), /Request timed out/);
    api.setRequestTimeoutMs(15000);
  });

  it('reuses cached GET response on HTTP 304 Not Modified and clears cache on mutation', async () => {
    await api.setToken('drv-tok');
    api.clearResponseCache();

    const capturedIfNoneMatch: Array<string | null> = [];
    let callStep = 0;

    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      callStep += 1;
      const headers = (init?.headers || {}) as Record<string, string>;
      capturedIfNoneMatch.push(headers['If-None-Match'] || null);

      if (callStep === 1) {
        return new Response(JSON.stringify({ orders: [{ id: 'ord-cached' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', ETag: 'W/"jobs-v1"' },
        });
      }

      if (callStep === 2) {
        return new Response(null, {
          status: 304,
          headers: { ETag: 'W/"jobs-v1"' },
        });
      }

      if (callStep === 3) {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ orders: [{ id: 'ord-fresh' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: 'W/"jobs-v2"' },
      });
    }) as typeof fetch;

    const initialJobs = await api.getJobs();
    assert.deepEqual(initialJobs, { orders: [{ id: 'ord-cached' }] });
    assert.equal(capturedIfNoneMatch[0], null);

    const notModifiedJobs = await api.getJobs();
    assert.deepEqual(notModifiedJobs, { orders: [{ id: 'ord-cached' }] });
    assert.equal(capturedIfNoneMatch[1], 'W/"jobs-v1"');

    await api.updateVehicleOdometer(125000);

    const freshJobs = await api.getJobs();
    assert.deepEqual(freshJobs, { orders: [{ id: 'ord-fresh' }] });
    assert.equal(capturedIfNoneMatch[3], null);
  });

  it('uploads directly to presigned S3 URL and caches resolved storage read URLs', async () => {
    await api.setToken('drv-tok');
    api.clearResponseCache();

    const capturedMethods: string[] = [];
    const capturedUrls: string[] = [];
    let presignReadCount = 0;

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const requestUrl = typeof input === 'string' ? input : input.toString();
      capturedUrls.push(requestUrl);
      capturedMethods.push(init?.method || 'GET');

      if (requestUrl.includes('/api/upload/presign')) {
        return new Response(
          JSON.stringify({
            mode: 's3',
            uploadUrl: 'https://bucket.s3.amazonaws.com/orders/proofs/photo.jpg?sig=1',
            headers: { 'Content-Type': 'image/jpeg' },
            url: '/api/storage?key=orders%2Fproofs%2Fphoto.jpg',
            key: 'orders/proofs/photo.jpg',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (requestUrl.startsWith('file://')) {
        return new Response(new Blob(['photo-bytes'], { type: 'image/jpeg' }), { status: 200 });
      }

      if (requestUrl.startsWith('https://bucket.s3.amazonaws.com/')) {
        return new Response(null, { status: 200 });
      }

      if (requestUrl.includes('/api/storage') && requestUrl.includes('mode=url')) {
        presignReadCount += 1;
        return new Response(
          JSON.stringify({
            url: 'https://bucket.s3.amazonaws.com/orders/proofs/photo.jpg?readSig=abc',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    }) as typeof fetch;

    const uploadResult = await api.uploadFile(
      'file:///tmp/photo.jpg',
      'photo.jpg',
      'image/jpeg',
      'orders/proofs'
    );

    assert.equal(uploadResult.provider, 's3');
    assert.equal(uploadResult.key, 'orders/proofs/photo.jpg');
    assert.equal(uploadResult.url, '/api/storage?key=orders%2Fproofs%2Fphoto.jpg');
    assert.ok(capturedMethods.includes('PUT'));

    const firstResolved = await api.resolveStorageUrl('/api/storage?key=orders%2Fproofs%2Fphoto.jpg');
    const secondResolved = await api.resolveStorageUrl('/api/storage?key=orders%2Fproofs%2Fphoto.jpg');

    assert.equal(
      firstResolved,
      'https://bucket.s3.amazonaws.com/orders/proofs/photo.jpg?readSig=abc'
    );
    assert.equal(secondResolved, firstResolved);
    assert.equal(presignReadCount, 1);

    const legacyResolved = await api.resolveStorageUrl('/uploads/legacy.jpg');
    assert.ok(legacyResolved.endsWith('/uploads/legacy.jpg'));
  });

  it('bypasses cached document ETag and sends Cache-Control no-cache when refresh bypasses cache', async () => {
    await api.setToken('drv-tok');
    api.clearResponseCache();

    const capturedHeaders: Array<Record<string, string>> = [];
    let requestCount = 0;

    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      requestCount += 1;
      const headers = (init?.headers || {}) as Record<string, string>;
      capturedHeaders.push(headers);

      if (requestCount === 1) {
        return new Response(
          JSON.stringify({ driver: { id: 'd1' }, vehicle: null, vehicleDocuments: [] }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', ETag: 'W/"docs-v1"' },
          }
        );
      }

      return new Response(
        JSON.stringify({
          driver: { id: 'd1' },
          vehicle: { id: 'v1', plateNumber: 'ABC-123' },
          vehicleDocuments: [{ id: 'doc-1', title: 'Istimara', type: 'ISTIMARA', fileUrl: '/api/storage?key=v1' }],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ETag: 'W/"docs-v2"' },
        }
      );
    }) as typeof fetch;

    const firstResponse = await api.getDocuments();
    const refreshedResponse = await api.getDocuments(true);

    assert.equal(firstResponse.vehicleDocuments.length, 0);
    assert.equal(refreshedResponse.vehicleDocuments.length, 1);
    assert.equal(capturedHeaders[1]['Cache-Control'], 'no-cache');
    assert.equal(capturedHeaders[1]['If-None-Match'], undefined);
  });

  it('preserves file:// URI on iOS FormData fallback and supports cache-bypassed getJobs', async () => {
    await api.setToken('drv-tok');
    api.clearResponseCache();

    let capturedFileUri = '';
    let capturedJobsCacheControl: string | undefined;
    const originalAppend = FormData.prototype.append;

    FormData.prototype.append = function (key: string, value: unknown, fileName?: string) {
      if (key === 'file' && value && typeof value === 'object' && 'uri' in value) {
        capturedFileUri = String((value as { uri: unknown }).uri);
      }
      return fileName === undefined
        ? originalAppend.call(this, key, String(value))
        : originalAppend.call(this, key, value as Blob, fileName);
    };

    try {
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const requestUrl = typeof input === 'string' ? input : input.toString();
        if (requestUrl.includes('/api/upload/presign')) {
          return new Response(JSON.stringify({ mode: 'local' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (requestUrl.includes('/api/upload')) {
          return new Response(JSON.stringify({ url: '/api/storage?key=doc.pdf' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (requestUrl.includes('/api/driver/jobs')) {
          const headers = (init?.headers || {}) as Record<string, string>;
          capturedJobsCacheControl = headers['Cache-Control'];
          return new Response(JSON.stringify({ orders: [{ id: 'ord-live' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({}), { status: 404 });
      }) as typeof fetch;

      const uploaded = await api.uploadFile('file:///var/mobile/doc.pdf', 'doc.pdf', 'application/pdf', 'drivers/documents');
      assert.equal(uploaded.url, '/api/storage?key=doc.pdf');
      assert.equal(capturedFileUri, 'file:///var/mobile/doc.pdf');

      const jobsResponse = await api.getJobs(undefined, true);
      assert.equal(jobsResponse.orders.length, 1);
      assert.equal(capturedJobsCacheControl, 'no-cache');
    } finally {
      FormData.prototype.append = originalAppend;
    }
  });
});
