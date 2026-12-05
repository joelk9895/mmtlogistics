import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { NextRequest } = require('next/server') as typeof import('next/server');
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  alias: {
    '@/lib/prisma': path.join(webRoot, '__tests__/mocks/prisma.ts'),
    '@/lib/session': path.join(webRoot, '__tests__/mocks/session.ts'),
    '@/lib/auth': path.join(webRoot, '__tests__/mocks/auth.ts'),
    '@': webRoot,
  },
});

const jitiRealProxy = createJiti(import.meta.url, { alias: { '@': webRoot } });
const realSession = jitiRealProxy(path.join(webRoot, 'lib/session.ts')) as typeof import('@/lib/session');
const authPolicy = jitiRealProxy(path.join(webRoot, 'lib/auth-policy.ts')) as typeof import('@/lib/auth-policy');
const proxyModule = jitiRealProxy(path.join(webRoot, 'proxy.ts')) as typeof import('@/proxy');

const { prismaState } = jiti(path.join(webRoot, '__tests__/mocks/prisma.ts')) as typeof import('./mocks/prisma');
const { sessionState } = jiti(path.join(webRoot, '__tests__/mocks/session.ts')) as typeof import('./mocks/session');
const locationRoute = jiti(path.join(webRoot, 'app/api/driver/location/route.ts')) as typeof import('@/app/api/driver/location/route');
const vendorsRoute = jiti(path.join(webRoot, 'app/api/vendors/route.ts')) as typeof import('@/app/api/vendors/route');
const ordersRoute = jiti(path.join(webRoot, 'app/api/orders/route.ts')) as typeof import('@/app/api/orders/route');
const statsRoute = jiti(path.join(webRoot, 'app/api/admin/stats/route.ts')) as typeof import('@/app/api/admin/stats/route');

describe('lib/auth-policy', () => {
  it('resolves role requirements cleanly across public, operational, and admin API paths', () => {
    assert.equal(authPolicy.getRequiredRolesForApiPath('/api/auth/login', 'POST'), null);
    assert.equal(authPolicy.getRequiredRolesForApiPath('/api/auth/logout', 'POST'), null);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/driver/location', 'POST'), ['ADMIN', 'DISPATCHER', 'DRIVER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/driver/location', 'GET'), ['ADMIN', 'DISPATCHER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/driver/jobs', 'GET'), ['ADMIN', 'DISPATCHER', 'DRIVER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/upload', 'POST'), ['ADMIN', 'DISPATCHER', 'DRIVER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/upload/presign', 'POST'), ['ADMIN', 'DISPATCHER', 'DRIVER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/storage', 'GET'), ['ADMIN', 'DISPATCHER', 'DRIVER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/admin/stats', 'GET'), ['ADMIN', 'DISPATCHER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/vehicles/v-1', 'DELETE'), ['ADMIN', 'DISPATCHER']);
    assert.deepEqual(authPolicy.getRequiredRolesForApiPath('/api/vendors/vnd-1', 'PATCH'), ['ADMIN', 'DISPATCHER']);
  });

  it('validates roles and rejects empty or mismatched roles', () => {
    assert.equal(authPolicy.isRoleAuthorized(undefined, authPolicy.ADMIN_DISPATCHER_ROLES), false);
    assert.equal(authPolicy.isRoleAuthorized('DRIVER', authPolicy.ADMIN_DISPATCHER_ROLES), false);
    assert.equal(authPolicy.isRoleAuthorized('CUSTOMER', authPolicy.OPERATIONAL_ROLES), false);
    assert.equal(authPolicy.isRoleAuthorized('DRIVER', authPolicy.OPERATIONAL_ROLES), true);
    assert.equal(authPolicy.isRoleAuthorized('DISPATCHER', authPolicy.ADMIN_DISPATCHER_ROLES), true);
  });

  it('extracts bearer tokens and honors NODE_ENV=production secret requirement', () => {
    const previousEnv = process.env.NODE_ENV;
    const previousSecret = process.env.API_SECRET_TOKEN;

    assert.equal(
      authPolicy.extractBearerToken(new Request('https://example.com', { headers: { Authorization: 'Bearer abc' } })),
      'abc'
    );
    assert.equal(authPolicy.extractBearerToken(new Request('https://example.com')), null);

    try {
      Reflect.set(process.env, 'NODE_ENV', 'production');
      delete process.env.API_SECRET_TOKEN;
      assert.equal(authPolicy.resolveConfiguredApiToken(), null);
      assert.equal(
        authPolicy.hasValidServiceApiToken(
          new Request('https://example.com', { headers: { Authorization: 'Bearer secret_token_123' } })
        ),
        false
      );

      process.env.API_SECRET_TOKEN = 'custom_prod_secret';
      assert.equal(
        authPolicy.hasValidServiceApiToken(
          new Request('https://example.com', { headers: { 'X-API-Key': 'custom_prod_secret' } })
        ),
        true
      );
    } finally {
      Reflect.set(process.env, 'NODE_ENV', previousEnv);
      if (previousSecret === undefined) {
        delete process.env.API_SECRET_TOKEN;
      } else {
        process.env.API_SECRET_TOKEN = previousSecret;
      }
    }
  });
});

describe('proxy API role enforcement', () => {
  it('blocks unauthenticated and unauthorized roles on admin API endpoints while allowing public auth and permitted roles', async () => {
    const preflightRes = await proxyModule.proxy(new NextRequest('https://example.com/api/orders', { method: 'OPTIONS' }));
    assert.equal(preflightRes.status, 204);

    const loginRes = await proxyModule.proxy(new NextRequest('https://example.com/api/auth/login', { method: 'POST' }));
    assert.equal(loginRes.status, 200);

    const unauthStatsRes = await proxyModule.proxy(new NextRequest('https://example.com/api/admin/stats'));
    assert.equal(unauthStatsRes.status, 401);

    const driverToken = await realSession.encrypt({ userId: 'drv-1', role: 'DRIVER', email: 'driver@mmt.sa' });
    const driverStatsRes = await proxyModule.proxy(
      new NextRequest('https://example.com/api/admin/stats', {
        headers: { Authorization: `Bearer ${driverToken}` },
      })
    );
    assert.equal(driverStatsRes.status, 403);

    const driverLocationsGetRes = await proxyModule.proxy(
      new NextRequest('https://example.com/api/driver/location', {
        headers: { Authorization: `Bearer ${driverToken}` },
      })
    );
    assert.equal(driverLocationsGetRes.status, 403);

    const driverLocationsPostRes = await proxyModule.proxy(
      new NextRequest('https://example.com/api/driver/location', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
      })
    );
    assert.equal(driverLocationsPostRes.status, 200);

    const adminToken = await realSession.encrypt({ userId: 'adm-1', role: 'ADMIN', email: 'admin@mmt.sa' });
    const adminStatsRes = await proxyModule.proxy(
      new NextRequest('https://example.com/api/admin/stats', {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    assert.equal(adminStatsRes.status, 200);
  });
});

describe('Route role enforcement across /api/driver/location and admin endpoints', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.driverFindMany = async () => [];
  });

  it('forbids DRIVER from listing fleet GPS locations and forbids CUSTOMER from updating GPS', async () => {
    sessionState.currentSession = { userId: 'drv-1', role: 'DRIVER', driverId: 'd-1' };
    const driverGetRes = await locationRoute.GET(new Request('http://localhost:3000/api/driver/location'));
    assert.equal(driverGetRes.status, 403);

    sessionState.currentSession = { userId: 'cust-1', role: 'CUSTOMER' };
    const customerPostRes = await locationRoute.POST(
      new Request('http://localhost:3000/api/driver/location', {
        method: 'POST',
        body: JSON.stringify({ latitude: 24.7, longitude: 46.7 }),
      })
    );
    assert.equal(customerPostRes.status, 403);

    sessionState.currentSession = { userId: 'adm-1', role: 'ADMIN' };
    const adminGetRes = await locationRoute.GET(new Request('http://localhost:3000/api/driver/location'));
    assert.equal(adminGetRes.status, 200);
  });

  it('rejects non-admin roles with 403 on admin/fleet endpoints', async () => {
    sessionState.currentSession = { userId: 'drv-1', role: 'DRIVER', driverId: 'd-1' };

    assert.equal((await vendorsRoute.GET(new Request('http://localhost:3000/api/vendors'))).status, 403);
    assert.equal((await ordersRoute.GET(new Request('http://localhost:3000/api/orders'))).status, 403);
    assert.equal((await statsRoute.GET(new Request('http://localhost:3000/api/admin/stats'))).status, 403);
  });
});
