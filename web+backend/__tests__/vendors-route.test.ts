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
    bcrypt: path.join(webRoot, '__tests__/mocks/bcrypt.ts'),
    '@': webRoot,
  },
});

const { prismaState } = jiti(path.join(webRoot, '__tests__/mocks/prisma.ts')) as typeof import('./mocks/prisma');
const { sessionState } = jiti(path.join(webRoot, '__tests__/mocks/session.ts')) as typeof import('./mocks/session');

const vendorsRoute = jiti(path.join(webRoot, 'app/api/vendors/route.ts')) as typeof import('@/app/api/vendors/route');
const vendorDetailRoute = jiti(path.join(webRoot, 'app/api/vendors/[id]/route.ts')) as typeof import('@/app/api/vendors/[id]/route');

describe('API /api/vendors GET', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.vendorFindMany = async () => [];
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await vendorsRoute.GET(new Request('http://localhost:3000/api/vendors'));
    assert.equal(res.status, 401);
  });

  it('returns vendor list with fleet metrics and compliance calculation', async () => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };

    const mockVendors = [
      {
        id: 'vnd-1',
        vendorCode: 'VND-001',
        name: 'Al-Buraq Express Fleets',
        status: 'ACTIVE',
        fleetSize: 25,
        crExpiryDate: new Date(Date.now() + 100 * 24 * 60 * 60 * 1000), // Valid
        transportLicenseExpiry: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000),
        _count: { orders: 12 },
      },
      {
        id: 'vnd-2',
        vendorCode: 'VND-002',
        name: 'Fast Track Logistics',
        status: 'ACTIVE',
        fleetSize: 10,
        crExpiryDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), // Expiring in 10 days
        transportLicenseExpiry: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        _count: { orders: 3 },
      },
    ];

    prismaState.vendorFindMany = async () => mockVendors;

    const res = await vendorsRoute.GET(new Request('http://localhost:3000/api/vendors'));
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.vendors.length, 2);
    assert.equal(body.summary.totalCount, 2);
    assert.equal(body.summary.activeCount, 2);
    assert.equal(body.summary.totalFleetCapacity, 35);
    assert.equal(body.summary.expiringLicensesCount, 1);
    assert.equal(body.vendors[0].compliance.status, 'VALID');
    assert.equal(body.vendors[1].compliance.status, 'EXPIRING_SOON');
  });

  it('filters by expiringSoon flag', async () => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };

    const mockVendors = [
      {
        id: 'vnd-1',
        vendorCode: 'VND-001',
        name: 'Safe Vendor',
        status: 'ACTIVE',
        fleetSize: 10,
        crExpiryDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        _count: { orders: 0 },
      },
      {
        id: 'vnd-2',
        vendorCode: 'VND-002',
        name: 'Urgent Vendor',
        status: 'ACTIVE',
        fleetSize: 5,
        crExpiryDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // Expired
        _count: { orders: 0 },
      },
    ];

    prismaState.vendorFindMany = async () => mockVendors;

    const res = await vendorsRoute.GET(new Request('http://localhost:3000/api/vendors?expiringSoon=true'));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.vendors.length, 1);
    assert.equal(body.vendors[0].name, 'Urgent Vendor');
  });
});

describe('API /api/vendors POST', () => {
  beforeEach(() => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };
    prismaState.vendorFindUnique = async () => null;
    prismaState.vendorFindFirst = async () => null;
    prismaState.vendorCreate = async (args: any) => ({ id: 'vnd-new', ...args.data });
  });

  it('returns 401 when unauthenticated', async () => {
    sessionState.currentSession = null;
    const req = new Request('http://localhost:3000/api/vendors', {
      method: 'POST',
      body: JSON.stringify({ name: 'Fleet Co', contactPerson: 'Tariq', phone: '0501234567' }),
    });
    const res = await vendorsRoute.POST(req);
    assert.equal(res.status, 401);
  });

  it('validates required fields: name, contactPerson, and phone', async () => {
    const reqMissingName = new Request('http://localhost:3000/api/vendors', {
      method: 'POST',
      body: JSON.stringify({ name: '', contactPerson: 'Tariq', phone: '0501234567' }),
    });
    const res1 = await vendorsRoute.POST(reqMissingName);
    assert.equal(res1.status, 400);
    assert.equal((await res1.json()).error, 'Fleet provider name is required');

    const reqMissingContact = new Request('http://localhost:3000/api/vendors', {
      method: 'POST',
      body: JSON.stringify({ name: 'Fleet Co', contactPerson: '', phone: '0501234567' }),
    });
    const res2 = await vendorsRoute.POST(reqMissingContact);
    assert.equal(res2.status, 400);
    assert.equal((await res2.json()).error, 'Primary contact person is required');

    const reqMissingPhone = new Request('http://localhost:3000/api/vendors', {
      method: 'POST',
      body: JSON.stringify({ name: 'Fleet Co', contactPerson: 'Tariq', phone: '' }),
    });
    const res3 = await vendorsRoute.POST(reqMissingPhone);
    assert.equal(res3.status, 400);
    assert.equal((await res3.json()).error, 'Phone number is required');
  });

  it('validates CR format and checks for duplicates', async () => {
    const reqBadCr = new Request('http://localhost:3000/api/vendors', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Fleet Co',
        contactPerson: 'Tariq',
        phone: '0501234567',
        crNumber: '123',
      }),
    });
    const resBad = await vendorsRoute.POST(reqBadCr);
    assert.equal(resBad.status, 400);
    assert.match((await resBad.json()).error, /Commercial Registration \(CR\) must be exactly 10 digits/);

    prismaState.vendorFindUnique = async () => ({ id: 'vnd-existing', crNumber: '1010998877' });
    const reqDuplicate = new Request('http://localhost:3000/api/vendors', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Fleet Co',
        contactPerson: 'Tariq',
        phone: '0501234567',
        crNumber: '1010998877',
      }),
    });
    const resDup = await vendorsRoute.POST(reqDuplicate);
    assert.equal(resDup.status, 409);
    assert.match((await resDup.json()).error, /already exists/);
  });

  it('creates vendor with sequential vendorCode and 201 status', async () => {
    prismaState.vendorFindFirst = async () => ({ vendorCode: 'VND-005' });
    let createdPayload: any = null;
    prismaState.vendorCreate = async (args: any) => {
      createdPayload = args.data;
      return { id: 'vnd-6', ...args.data };
    };

    const req = new Request('http://localhost:3000/api/vendors', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Al-Majd Fast Haulage',
        nameAr: 'المجد للنقل السريع',
        contactPerson: 'Saleh Al-Shehri',
        phone: '+966551234567',
        fleetSize: 14,
        vehicleTypesOffered: 'Reefer, Flatbed 40ft',
        city: 'Riyadh',
        crNumber: '1010554433',
      }),
    });
    const res = await vendorsRoute.POST(req);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.vendorCode, 'VND-006');
    assert.equal(createdPayload.vendorCode, 'VND-006');
    assert.equal(createdPayload.name, 'Al-Majd Fast Haulage');
    assert.equal(createdPayload.fleetSize, 14);
  });
});

describe('API /api/vendors/[id]', () => {
  beforeEach(() => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };
    prismaState.vendorFindUnique = async () => null;
    prismaState.vendorUpdate = async (args: any) => ({ id: args.where.id, ...args.data });
    prismaState.vendorDelete = async (args: any) => ({ id: args.where.id });
  });

  it('GET returns 404 when missing and 200 with vendor details when found', async () => {
    const res1 = await vendorDetailRoute.GET(new Request('http://localhost:3000/api/vendors/v-missing'), {
      params: Promise.resolve({ id: 'v-missing' }),
    });
    assert.equal(res1.status, 404);

    prismaState.vendorFindUnique = async (args: any) => {
      if (args.where.id === 'v-10') {
        return {
          id: 'v-10',
          vendorCode: 'VND-010',
          name: 'Najd Cargo',
          orders: [],
          _count: { orders: 0 },
        };
      }
      return null;
    };

    const res2 = await vendorDetailRoute.GET(new Request('http://localhost:3000/api/vendors/v-10'), {
      params: Promise.resolve({ id: 'v-10' }),
    });
    assert.equal(res2.status, 200);
    const body = await res2.json();
    assert.equal(body.vendorCode, 'VND-010');
    assert.ok(body.compliance);
  });

  it('PATCH validates fields and updates vendor', async () => {
    prismaState.vendorFindUnique = async () => ({
      id: 'v-10',
      vendorCode: 'VND-010',
      name: 'Najd Cargo',
      crNumber: '1010112233',
    });

    let updatePayload: any = null;
    prismaState.vendorUpdate = async (args: any) => {
      updatePayload = args.data;
      return { id: args.where.id, ...args.data };
    };

    const req = new Request('http://localhost:3000/api/vendors/v-10', {
      method: 'PATCH',
      body: JSON.stringify({
        fleetSize: 30,
        city: 'Dammam',
      }),
    });
    const res = await vendorDetailRoute.PATCH(req, {
      params: Promise.resolve({ id: 'v-10' }),
    });
    assert.equal(res.status, 200);
    assert.equal(updatePayload.fleetSize, 30);
    assert.equal(updatePayload.city, 'Dammam');
  });

  it('DELETE deactivates when orders exist and deletes when no orders exist', async () => {
    prismaState.vendorFindUnique = async () => ({
      id: 'v-active-orders',
      _count: { orders: 5 },
    });
    let updatedStatus: any = null;
    prismaState.vendorUpdate = async (args: any) => {
      updatedStatus = args.data.status;
      return { id: args.where.id, ...args.data };
    };

    const res1 = await vendorDetailRoute.DELETE(new Request('http://localhost:3000/api/vendors/v-active-orders'), {
      params: Promise.resolve({ id: 'v-active-orders' }),
    });
    assert.equal(res1.status, 200);
    const body1 = await res1.json();
    assert.equal(body1.deactivated, true);
    assert.equal(updatedStatus, 'INACTIVE');

    prismaState.vendorFindUnique = async () => ({
      id: 'v-clean',
      _count: { orders: 0 },
    });
    let deletedId: any = null;
    prismaState.vendorDelete = async (args: any) => {
      deletedId = args.where.id;
      return { id: args.where.id };
    };

    const res2 = await vendorDetailRoute.DELETE(new Request('http://localhost:3000/api/vendors/v-clean'), {
      params: Promise.resolve({ id: 'v-clean' }),
    });
    assert.equal(res2.status, 200);
    const body2 = await res2.json();
    assert.equal(body2.deleted, true);
    assert.equal(deletedId, 'v-clean');
  });
});
