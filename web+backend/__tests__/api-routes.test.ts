import { describe, it, beforeEach } from 'node:test';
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
    '@/lib/prisma': path.join(webRoot, '__tests__/mocks/prisma.ts'),
    '@/lib/session': path.join(webRoot, '__tests__/mocks/session.ts'),
    bcrypt: path.join(webRoot, '__tests__/mocks/bcrypt.ts'),
    '@': webRoot,
  },
});

const { prismaState } = jiti(path.join(webRoot, '__tests__/mocks/prisma.ts')) as typeof import('./mocks/prisma');
const { sessionState } = jiti(path.join(webRoot, '__tests__/mocks/session.ts')) as typeof import('./mocks/session');
const { bcryptState } = jiti(path.join(webRoot, '__tests__/mocks/bcrypt.ts')) as typeof import('./mocks/bcrypt');

const {
  getPlatformSettings,
  invalidatePlatformSettingsCache,
  setCachedPlatformSettings,
} = jiti(path.join(webRoot, 'lib/platform-settings.ts')) as typeof import('@/lib/platform-settings');
const loginRoute = jiti(path.join(webRoot, 'app/api/auth/login/route.ts')) as typeof import('@/app/api/auth/login/route');
const logoutRoute = jiti(path.join(webRoot, 'app/api/auth/logout/route.ts')) as typeof import('@/app/api/auth/logout/route');
const settingsRoute = jiti(path.join(webRoot, 'app/api/admin/settings/route.ts')) as typeof import('@/app/api/admin/settings/route');
const driverMaintRoute = jiti(path.join(webRoot, 'app/api/driver/vehicle/maintenance/route.ts')) as typeof import('@/app/api/driver/vehicle/maintenance/route');

describe('lib/platform-settings: getPlatformSettings', () => {
  beforeEach(() => {
    invalidatePlatformSettingsCache();
    prismaState.platformSettingsFindUnique = async () => null;
  });

  it('upserts default platform settings row when missing and caches result', async () => {
    let findCalls = 0;
    let calledWith: any = null;
    prismaState.platformSettingsFindUnique = async () => {
      findCalls += 1;
      return null;
    };
    prismaState.platformSettingsUpsert = async (args: any) => {
      calledWith = args;
      return { id: 'default', companyName: 'MMT Logistics', currency: 'SAR' };
    };

    const res = await getPlatformSettings();
    const cachedRes = await getPlatformSettings();

    assert.deepEqual(calledWith, {
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
    assert.equal(findCalls, 1);
    assert.equal(res.companyName, 'MMT Logistics');
    assert.equal(cachedRes.companyName, 'MMT Logistics');
  });

  it('returns existing row via findUnique without writing when present and refreshes after invalidation', async () => {
    let upsertCalls = 0;
    prismaState.platformSettingsFindUnique = async () => ({
      id: 'default',
      companyName: 'Cached Co',
      currency: 'SAR',
    });
    prismaState.platformSettingsUpsert = async () => {
      upsertCalls += 1;
      return { id: 'default' };
    };

    const res = await getPlatformSettings();
    assert.equal(upsertCalls, 0);
    assert.equal(res.companyName, 'Cached Co');

    setCachedPlatformSettings({
      id: 'default',
      companyName: 'Updated Co',
      supportEmail: null,
      supportPhone: null,
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      defaultAnnualLeaveDays: 21,
      defaultMonthlyAllowance: 0,
      defaultNoticePeriodDays: 30,
      updatedAt: new Date(),
    });
    const updatedRes = await getPlatformSettings();
    assert.equal(updatedRes.companyName, 'Updated Co');
  });
});

describe('API /api/auth/login & /api/auth/logout', () => {
  beforeEach(() => {
    sessionState.createdPayloads = [];
    sessionState.deletedCount = 0;
    bcryptState.compareResult = true;
    prismaState.userFindUnique = async () => null;
  });

  it('POST /api/auth/login returns 400 when email or password is missing', async () => {
    const req = new Request('https://example.com/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'driver@mmt.sa' }),
    });
    const res = await loginRoute.POST(req);
    assert.equal(res.status, 400);
  });

  it('POST /api/auth/login returns 401 for unknown user or bad password', async () => {
    const req1 = new Request('https://example.com/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'missing@mmt.sa', password: '123' }),
    });
    assert.equal((await loginRoute.POST(req1)).status, 401);

    prismaState.userFindUnique = async () => ({
      id: 'u1',
      email: 'driver@mmt.sa',
      password: 'hashed_pw',
      role: 'DRIVER',
      driverId: 'd1',
      customerId: null,
    });
    bcryptState.compareResult = false;
    const req2 = new Request('https://example.com/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'driver@mmt.sa', password: 'wrong' }),
    });
    assert.equal((await loginRoute.POST(req2)).status, 401);
  });

  it('POST /api/auth/login creates session and returns token on valid credentials', async () => {
    prismaState.userFindUnique = async () => ({
      id: 'u1',
      email: 'driver@mmt.sa',
      password: 'hashed_pw',
      role: 'DRIVER',
      driverId: 'd1',
      customerId: null,
    });
    bcryptState.compareResult = true;

    const req = new Request('https://example.com/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'driver@mmt.sa', password: 'correct' }),
    });
    const res = await loginRoute.POST(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.ok(json.token.startsWith('mock-jwt.'));
    assert.equal(json.user.driverId, 'd1');
    assert.equal(sessionState.createdPayloads.length, 1);
  });

  it('POST /api/auth/logout deletes session cookie', async () => {
    const res = await logoutRoute.POST();
    assert.equal(res.status, 200);
    assert.equal(sessionState.deletedCount, 1);
    const json = await res.json();
    assert.equal(json.message, 'Logged out successfully');
  });
});

describe('API /api/admin/settings', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
  });

  it('rejects non-admin users on GET and PUT with 401', async () => {
    sessionState.currentSession = { userId: 'u1', role: 'DRIVER' };
    const getReq = new Request('https://example.com/api/admin/settings');
    assert.equal((await settingsRoute.GET(getReq)).status, 401);

    const putReq = new Request('https://example.com/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({}),
    });
    assert.equal((await settingsRoute.PUT(putReq)).status, 401);
  });

  it('validates numeric fields and upserts normalized settings for ADMIN', async () => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };

    const invalidReq = new Request('https://example.com/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        defaultAnnualLeaveDays: -5,
        defaultMonthlyAllowance: 500,
        defaultNoticePeriodDays: 7,
      }),
    });
    assert.equal((await settingsRoute.PUT(invalidReq)).status, 400);

    let capturedUpdate: any = null;
    prismaState.platformSettingsUpsert = async (args: any) => {
      capturedUpdate = args.update;
      return { id: 'default', ...args.update };
    };

    const validReq = new Request('https://example.com/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        companyName: '  MMT KSA  ',
        currency: 'sar',
        timezone: 'Asia/Riyadh',
        defaultAnnualLeaveDays: 21,
        defaultMonthlyAllowance: 1500,
        defaultNoticePeriodDays: 14,
      }),
    });
    const res = await settingsRoute.PUT(validReq);
    assert.equal(res.status, 200);
    assert.equal(capturedUpdate.companyName, 'MMT KSA');
    assert.equal(capturedUpdate.currency, 'SAR');
    assert.equal(capturedUpdate.defaultAnnualLeaveDays, 21);
  });
});

describe('API /api/driver/vehicle/maintenance', () => {
  beforeEach(() => {
    sessionState.currentSession = { userId: 'u-drv', role: 'DRIVER', driverId: 'drv-1' };
    prismaState.driverFindUnique = async () => ({
      id: 'drv-1',
      firstName: 'Ali',
      lastName: 'Hassan',
      employeeId: 'EMP-12',
      primaryVehicle: { id: 'veh-1', currentOdometerKm: 10000 },
    });
    prismaState.maintenanceRecordCreate = async (args: any) => ({ id: 'm-99', ...args.data });
    prismaState.vehicleUpdate = async (args: any) => ({ id: args.where.id, ...args.data });
  });

  it('returns 401 when unauthenticated and 400 when title is missing or no vehicle assigned', async () => {
    sessionState.currentSession = null;
    const unauthReq = new Request('https://example.com/api/driver/vehicle/maintenance', {
      method: 'POST',
      body: JSON.stringify({ title: 'Brake check' }),
    });
    assert.equal((await driverMaintRoute.POST(unauthReq)).status, 401);

    sessionState.currentSession = { userId: 'u-drv', role: 'DRIVER', driverId: 'drv-1' };
    const noTitleReq = new Request('https://example.com/api/driver/vehicle/maintenance', {
      method: 'POST',
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal((await driverMaintRoute.POST(noTitleReq)).status, 400);

    prismaState.driverFindUnique = async () => ({ id: 'drv-1', primaryVehicle: null });
    const noVehReq = new Request('https://example.com/api/driver/vehicle/maintenance', {
      method: 'POST',
      body: JSON.stringify({ title: 'Oil leak' }),
    });
    assert.equal((await driverMaintRoute.POST(noVehReq)).status, 400);
  });

  it('creates maintenance record, updates higher odometer, and flags vehicle IN_MAINTENANCE on CRITICAL severity', async () => {
    const vehicleUpdates: any[] = [];
    prismaState.vehicleUpdate = async (args: any) => {
      vehicleUpdates.push(args.data);
      return { id: 'veh-1', ...args.data };
    };

    const req = new Request('https://example.com/api/driver/vehicle/maintenance', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Engine overheat',
        type: 'EMERGENCY',
        category: 'Engine',
        severity: 'CRITICAL',
        odometerAtService: 12500,
      }),
    });

    const res = await driverMaintRoute.POST(req);
    assert.equal(res.status, 201);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.record.type, 'EMERGENCY');
    assert.equal(json.record.odometerAtService, 12500);
    assert.equal(vehicleUpdates.length, 2);
    assert.equal(vehicleUpdates[0].currentOdometerKm, 12500);
    assert.equal(vehicleUpdates[1].status, 'IN_MAINTENANCE');
  });
});
