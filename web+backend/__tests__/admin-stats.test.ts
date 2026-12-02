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
    '@/lib/auth': path.join(webRoot, '__tests__/mocks/auth.ts'),
    '@': webRoot,
  },
});

const { prismaState } = jiti(path.join(webRoot, '__tests__/mocks/prisma.ts')) as typeof import('./mocks/prisma');
const { sessionState } = jiti(path.join(webRoot, '__tests__/mocks/session.ts')) as typeof import('./mocks/session');
const { invalidatePlatformSettingsCache } = jiti(path.join(webRoot, 'lib/platform-settings.ts')) as typeof import('@/lib/platform-settings');

const { summarizeStatusCounts, buildYearLeaveWindow } = jiti(
  path.join(webRoot, 'lib/admin-stats.ts')
) as typeof import('@/lib/admin-stats');
const summaryRoute = jiti(path.join(webRoot, 'app/api/admin/requests/summary/route.ts')) as typeof import('@/app/api/admin/requests/summary/route');
const statsRoute = jiti(path.join(webRoot, 'app/api/admin/stats/route.ts')) as typeof import('@/app/api/admin/stats/route');

describe('lib/admin-stats: summarizeStatusCounts', () => {
  it('sums status group rows into total and status counts', () => {
    const result = summarizeStatusCounts([
      { status: 'PENDING', _count: { _all: 4 } },
      { status: 'IN_TRANSIT', _count: { _all: 7 } },
      { status: 'DELIVERED', _count: { _all: 15 } },
    ]);

    assert.equal(result.total, 26);
    assert.equal(result.byStatus.PENDING, 4);
    assert.equal(result.byStatus.IN_TRANSIT, 7);
    assert.equal(result.byStatus.DELIVERED, 15);
  });

  it('returns zero total and empty map for empty input', () => {
    const result = summarizeStatusCounts([]);

    assert.equal(result.total, 0);
    assert.deepEqual(result.byStatus, {});
  });
});

describe('lib/admin-stats: buildYearLeaveWindow', () => {
  it('constructs UTC Jan 1 to Dec 31 boundaries for the given year', () => {
    const window = buildYearLeaveWindow(2026);

    assert.equal(window.yearStart.toISOString(), '2026-01-01T00:00:00.000Z');
    assert.equal(window.yearEnd.toISOString(), '2026-12-31T23:59:59.999Z');
  });
});

describe('API /api/admin/requests/summary GET', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.driverLeaveCount = async () => 0;
    prismaState.driverExpenseCount = async () => 0;
    prismaState.maintenanceRecordCount = async () => 0;
  });

  it('rejects unauthenticated or non-admin users with 401', async () => {
    const unauthRes = await summaryRoute.GET(new Request('http://localhost:3000/api/admin/requests/summary'));
    assert.equal(unauthRes.status, 401);

    sessionState.currentSession = { userId: 'drv-1', role: 'DRIVER' };
    const driverRes = await summaryRoute.GET(new Request('http://localhost:3000/api/admin/requests/summary'));
    assert.equal(driverRes.status, 401);
  });

  it('returns aggregated pending request counts for ADMIN', async () => {
    sessionState.currentSession = { userId: 'adm-1', role: 'ADMIN' };
    prismaState.driverLeaveCount = async () => 2;
    prismaState.driverExpenseCount = async () => 5;
    prismaState.maintenanceRecordCount = async () => 3;

    const res = await summaryRoute.GET(new Request('http://localhost:3000/api/admin/requests/summary'));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, {
      pendingLeaves: 2,
      pendingExpenses: 5,
      pendingMaintenance: 3,
      totalPending: 10,
    });
  });
});

describe('API /api/admin/stats GET', () => {
  beforeEach(() => {
    invalidatePlatformSettingsCache();
    sessionState.currentSession = { userId: 'adm-1', role: 'ADMIN' };
    prismaState.platformSettingsFindUnique = async () => ({
      id: 'default',
      defaultAnnualLeaveDays: 21,
    });
    prismaState.driverGroupBy = async () => [{ status: 'ACTIVE', _count: { _all: 5 } }];
    prismaState.vehicleGroupBy = async () => [
      { status: 'ACTIVE', _count: { _all: 4 } },
      { status: 'IN_MAINTENANCE', _count: { _all: 1 } },
    ];
    prismaState.customerGroupBy = async () => [{ status: 'ACTIVE', _count: { _all: 8 } }];
    prismaState.orderGroupBy = async () => [
      { status: 'PENDING', _count: { _all: 2 } },
      { status: 'IN_TRANSIT', _count: { _all: 3 } },
      { status: 'DELIVERED', _count: { _all: 6 } },
    ];
    prismaState.orderFindMany = async () => [];
    prismaState.driverLeaveCount = async () => 1;
    prismaState.driverExpenseCount = async () => 2;
    prismaState.driverExpenseAggregate = async () => ({ _sum: { amount: 450 } });
    prismaState.maintenanceRecordCount = async () => 1;
    prismaState.driverLeaveFindMany = async () => [];
    prismaState.driverExpenseFindMany = async () => [];
    prismaState.maintenanceRecordFindMany = async () => [];
  });

  it('aggregates grouped counts and pending request totals cleanly', async () => {
    const res = await statsRoute.GET(new Request('http://localhost:3000/api/admin/stats'));
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.deepEqual(body.drivers, { total: 5, active: 5 });
    assert.deepEqual(body.vehicles, { total: 5, active: 4, inMaintenance: 1 });
    assert.deepEqual(body.customers, { total: 8, active: 8 });
    assert.deepEqual(body.orders, {
      total: 11,
      pending: 2,
      inTransit: 3,
      delivered: 6,
      cancelled: 0,
    });
    assert.equal(body.requests.totalPending, 4);
    assert.equal(body.requests.pendingExpensesAmount, 450);
  });
});
