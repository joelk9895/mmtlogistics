import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  alias: {
    '@': webRoot,
  },
});

const { NextRequest } = jiti('next/server') as typeof import('next/server');

const sessionModule = jiti(path.join(webRoot, 'lib/session.ts')) as typeof import('@/lib/session');
const authModule = jiti(path.join(webRoot, 'lib/auth.ts')) as typeof import('@/lib/auth');

const { encrypt, decrypt, getSession, updateSession, refreshSessionFromRequest } = sessionModule;
const { authenticate } = authModule;

describe('lib/session: encrypt & decrypt', () => {
  it('round-trips a SessionPayload through HS256 JWT', async () => {
    const token = await encrypt({
      userId: 'usr-101',
      role: 'ADMIN',
      email: 'admin@mmt.sa',
    });

    assert.equal(typeof token, 'string');
    assert.equal(token.split('.').length, 3);

    const decoded = await decrypt(token);
    assert.ok(decoded);
    assert.equal(decoded.userId, 'usr-101');
    assert.equal(decoded.role, 'ADMIN');
    assert.equal(decoded.email, 'admin@mmt.sa');
  });

  it('returns null for tampered, malformed, or empty tokens', async () => {
    const token = await encrypt({ userId: 'u1', role: 'DRIVER', email: 'd@mmt.sa' });
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.invalid_signature`;

    assert.equal(await decrypt(tampered), null);
    assert.equal(await decrypt('not-a-jwt'), null);
    assert.equal(await decrypt(''), null);
  });
});

describe('lib/session: getSession & updateSession', () => {
  it('extracts session from Authorization Bearer header on Request', async () => {
    const token = await encrypt({ userId: 'drv-7', role: 'DRIVER', email: 'driver@mmt.sa' });
    const req = new Request('https://example.com/api/driver/me', {
      headers: { Authorization: `Bearer ${token}` },
    });

    const session = await getSession(req);
    assert.ok(session);
    assert.equal(session.userId, 'drv-7');
    assert.equal(session.role, 'DRIVER');
  });

  it('returns null from getSession when Request has invalid Bearer token and no cookie store', async () => {
    const req = new Request('https://example.com/api/driver/me', {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });

    const session = await getSession(req);
    assert.equal(session, null);
  });

  it('updateSession returns null when session cookie is missing or invalid', async () => {
    const noCookieReq = new NextRequest('https://example.com/admin');
    assert.equal(await updateSession(noCookieReq), null);

    const badCookieReq = new NextRequest('https://example.com/admin', {
      headers: { cookie: 'session=bad.token.value' },
    });
    assert.equal(await updateSession(badCookieReq), null);
  });

  it('updateSession refreshes the session cookie when valid', async () => {
    const token = await encrypt({ userId: 'usr-9', role: 'ADMIN', email: 'ops@mmt.sa' });
    const req = new NextRequest('https://example.com/admin', {
      headers: { cookie: `session=${token}` },
    });

    const res = await updateSession(req);
    assert.ok(res);
    const refreshedCookie = res.cookies.get('session');
    assert.ok(refreshedCookie);
    assert.equal(refreshedCookie.value, token);
    assert.equal(refreshedCookie.httpOnly, true);
    assert.equal(refreshedCookie.path, '/');
  });

  it('refreshSessionFromRequest returns both decoded session and refreshed response in one pass', async () => {
    assert.equal(await refreshSessionFromRequest(new NextRequest('https://example.com/admin')), null);

    const token = await encrypt({ userId: 'usr-12', role: 'ADMIN', email: 'admin@mmt.sa' });
    const req = new NextRequest('https://example.com/admin', {
      headers: { cookie: `session=${token}` },
    });

    const refreshed = await refreshSessionFromRequest(req);
    assert.ok(refreshed);
    assert.equal(refreshed.session.userId, 'usr-12');
    assert.equal(refreshed.session.role, 'ADMIN');
    assert.equal(refreshed.response.cookies.get('session')?.value, token);
  });
});

describe('lib/auth: authenticate', () => {
  it('allows requests with valid API secret Bearer token', async () => {
    const validToken = process.env.API_SECRET_TOKEN || 'secret_token_123';
    const req = new Request('https://example.com/api/orders', {
      headers: { Authorization: `Bearer ${validToken}` },
    });

    const result = await authenticate(req);
    assert.equal(result, null);
  });

  it('allows requests with valid X-API-Key header', async () => {
    const validToken = process.env.API_SECRET_TOKEN || 'secret_token_123';
    const req = new Request('https://example.com/api/orders', {
      headers: { 'X-API-Key': validToken },
    });

    const result = await authenticate(req);
    assert.equal(result, null);
  });

  it('allows ADMIN JWT Bearer sessions by default, rejects DRIVER with 403, and allows DRIVER when OPERATIONAL_ROLES is specified', async () => {
    const adminJwt = await encrypt({ userId: 'adm-1', role: 'ADMIN', email: 'admin@mmt.sa' });
    const adminReq = new Request('https://example.com/api/orders', {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });

    assert.equal(await authenticate(adminReq), null);

    const driverJwt = await encrypt({ userId: 'drv-22', role: 'DRIVER', email: 'd22@mmt.sa' });
    const ordersReq = new Request('https://example.com/api/orders', {
      headers: { Authorization: `Bearer ${driverJwt}` },
    });

    const forbiddenRes = await authenticate(ordersReq);
    assert.ok(forbiddenRes);
    assert.equal(forbiddenRes.status, 403);
    assert.deepEqual(await forbiddenRes.json(), { error: 'Forbidden' });

    const uploadReq = new Request('https://example.com/api/upload', {
      headers: { Authorization: `Bearer ${driverJwt}` },
    });

    assert.equal(await authenticate(uploadReq, ['ADMIN', 'DISPATCHER', 'DRIVER']), null);
  });

  it('returns 401 Unauthorized NextResponse when credentials are missing or invalid', async () => {
    const req = new Request('https://example.com/api/orders', {
      headers: { Authorization: 'Bearer wrong_token' },
    });

    const res = await authenticate(req);
    assert.ok(res);
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.deepEqual(body, { error: 'Unauthorized' });
  });
});
