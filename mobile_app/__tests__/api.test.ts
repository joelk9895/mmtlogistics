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
    await api.setServerUrl('https://mmtlogistics.vercel.app');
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
    assert.equal(api.getServerUrl(), 'https://mmtlogistics.vercel.app');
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

    const endpoints = requests.map((r) => `${r.method} ${r.url.replace('https://mmtlogistics.vercel.app', '')}`);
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
});
