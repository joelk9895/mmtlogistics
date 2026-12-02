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

const ordersRoute = jiti(path.join(webRoot, 'app/api/orders/route.ts')) as typeof import('@/app/api/orders/route');

describe('API /api/orders GET', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.orderFindMany = async () => [];
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await ordersRoute.GET(new Request('http://localhost:3000/api/orders'));
    assert.equal(res.status, 401);
  });

  it('queries orders with filter parameters when authenticated', async () => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };
    let capturedWhere: any = null;
    prismaState.orderFindMany = async (args: any) => {
      capturedWhere = args.where;
      return [
        { id: 'ord-101', trackingNumber: 'TRK-100101', status: 'IN_TRANSIT' },
      ];
    };

    const url = 'http://localhost:3000/api/orders?search=Riyadh&status=IN_TRANSIT&customerId=c-1&driverId=d-1&vendorId=vnd-1';
    const res = await ordersRoute.GET(new Request(url));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.length, 1);
    assert.equal(body[0].trackingNumber, 'TRK-100101');
    assert.equal(capturedWhere.status, 'IN_TRANSIT');
    assert.equal(capturedWhere.customerId, 'c-1');
    assert.equal(capturedWhere.assignedDriverId, 'd-1');
    assert.equal(capturedWhere.vendorId, 'vnd-1');
    assert.ok(Array.isArray(capturedWhere.OR));
  });

  it('uses lightweight projection with ?summary=true and fetches single order with ?id=', async () => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };
    let capturedSelect: any = null;
    let capturedTake: any = null;
    prismaState.orderFindMany = async (args: any) => {
      capturedSelect = args.select;
      capturedTake = args.take;
      return [{ id: 'ord-1', trackingNumber: 'TRK-1' }];
    };

    const summaryRes = await ordersRoute.GET(
      new Request('http://localhost:3000/api/orders?summary=true&limit=25')
    );
    assert.equal(summaryRes.status, 200);
    assert.equal(capturedTake, 25);
    assert.equal(capturedSelect.attachmentReferences, undefined);
    assert.equal(capturedSelect.trackingNumber, true);

    prismaState.orderFindUnique = async (args: any) =>
      args.where.id === 'ord-99' ? { id: 'ord-99', attachmentReferences: '[]' } : null;

    const singleRes = await ordersRoute.GET(
      new Request('http://localhost:3000/api/orders?id=ord-99')
    );
    assert.equal(singleRes.status, 200);
    assert.equal((await singleRes.json()).id, 'ord-99');

    const missingRes = await ordersRoute.GET(
      new Request('http://localhost:3000/api/orders?id=missing')
    );
    assert.equal(missingRes.status, 404);
  });
});

describe('API /api/orders POST validations', () => {
  beforeEach(() => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };
    prismaState.customerFindUnique = async () => ({ id: 'c-1', status: 'ACTIVE', division: 'Logistics', brand: 'FastTrack' });
    prismaState.driverFindUnique = async () => ({ id: 'd-1', status: 'ACTIVE', leaves: [] });
    prismaState.vehicleFindUnique = async () => ({ id: 'v-1', status: 'ACTIVE' });
    prismaState.orderFindFirst = async () => null;
    prismaState.orderFindMany = async () => [];
  });

  it('rejects invalid serviceProvider', async () => {
    const req = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({ serviceProvider: 'THIRD_PARTY' }),
    });
    const res = await ordersRoute.POST(req);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /Service provider must be COMPANY or OUTSOURCE/);
  });

  it('requires customerId and at least two route locations with valid addresses', async () => {
    // Missing customer
    const req1 = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({ serviceProvider: 'COMPANY', customerId: '' }),
    });
    const res1 = await ordersRoute.POST(req1);
    assert.equal(res1.status, 400);
    assert.equal((await res1.json()).error, 'Customer is required');

    // Less than 2 locations
    const req2 = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'COMPANY',
        customerId: 'c-1',
        locations: [{ address: 'Warehouse A' }],
      }),
    });
    const res2 = await ordersRoute.POST(req2);
    assert.equal(res2.status, 400);
    assert.equal((await res2.json()).error, 'A pickup and drop-off location are required');

    // Blank address stop
    const req3 = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'COMPANY',
        customerId: 'c-1',
        locations: [{ address: 'Warehouse A' }, { address: '   ' }],
      }),
    });
    const res3 = await ordersRoute.POST(req3);
    assert.equal(res3.status, 400);
    assert.equal((await res3.json()).error, 'An address is required for every route stop');
  });

  it('requires provider name for OUTSOURCE orders', async () => {
    const req = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'OUTSOURCE',
        customerId: 'c-1',
        locations: [{ address: 'Riyadh Hub' }, { address: 'Dammam Port' }],
        serviceProviderName: '',
      }),
    });
    const res = await ordersRoute.POST(req);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'Provider name is required for outsourced orders');
  });

  it('rejects blacklisted or non-existent customer', async () => {
    prismaState.customerFindUnique = async () => null;
    const req1 = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'COMPANY',
        customerId: 'c-missing',
        locations: [{ address: 'Stop 1' }, { address: 'Stop 2' }],
      }),
    });
    const res1 = await ordersRoute.POST(req1);
    assert.equal(res1.status, 400);
    assert.equal((await res1.json()).error, 'Customer not found');

    prismaState.customerFindUnique = async () => ({ id: 'c-bl', status: 'BLACKLISTED' });
    const req2 = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'COMPANY',
        customerId: 'c-bl',
        locations: [{ address: 'Stop 1' }, { address: 'Stop 2' }],
      }),
    });
    const res2 = await ordersRoute.POST(req2);
    assert.equal(res2.status, 400);
    assert.match((await res2.json()).error, /Customer is blacklisted/);
  });

  it('validates driver availability and prevents assignment during approved leave', async () => {
    prismaState.driverFindUnique = async () => ({
      id: 'd-1',
      status: 'ACTIVE',
      leaves: [
        { startDate: new Date('2026-06-01T00:00:00Z'), endDate: new Date('2026-06-10T23:59:59Z') },
      ],
    });

    const req = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'COMPANY',
        customerId: 'c-1',
        assignedDriverId: 'd-1',
        scheduledPickup: '2026-06-05T10:00:00Z',
        locations: [
          { address: 'Loc 1', scheduledDate: '2026-06-05T10:00:00Z' },
          { address: 'Loc 2', scheduledDate: '2026-06-05T16:00:00Z' },
        ],
      }),
    });
    const res = await ordersRoute.POST(req);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'Selected driver is on approved leave for the scheduled date');
  });

  it('detects overlapping active assignments and returns 409 conflict', async () => {
    prismaState.orderFindMany = async () => [
      {
        id: 'ord-existing',
        trackingNumber: 'TRK-999',
        scheduledPickup: new Date('2026-07-01T10:00:00Z'),
        scheduledDelivery: new Date('2026-07-01T18:00:00Z'),
        locations: [
          { scheduledDate: new Date('2026-07-01T10:00:00Z') },
          { scheduledDate: new Date('2026-07-01T18:00:00Z') },
        ],
      },
    ];

    const req = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'COMPANY',
        customerId: 'c-1',
        assignedDriverId: 'd-1',
        locations: [
          { address: 'Loc 1', scheduledDate: '2026-07-01T12:00:00Z' },
          { address: 'Loc 2', scheduledDate: '2026-07-01T14:00:00Z' },
        ],
      }),
    });
    const res = await ordersRoute.POST(req);
    assert.equal(res.status, 409);
    assert.match((await res.json()).error, /Selected driver is already assigned to TRK-999/);
  });

  it('creates order successfully and increments tracking number', async () => {
    prismaState.orderFindFirst = async () => ({ trackingNumber: 'TRK-100050' });
    let createdPayload: any = null;
    prismaState.orderCreate = async (args: any) => {
      createdPayload = args.data;
      return { id: 'ord-new', ...args.data };
    };

    const req = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'COMPANY',
        customerId: 'c-1',
        customerPoNumber: 'PO-2026-X',
        totalAmount: 1500,
        locations: [
          { address: 'Origin Warehouse, Riyadh', scheduledDate: '2026-08-01T08:00:00Z' },
          { address: 'Destination Yard, Jeddah', scheduledDate: '2026-08-01T20:00:00Z' },
        ],
      }),
    });
    const res = await ordersRoute.POST(req);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.trackingNumber, 'TRK-100051');
    assert.equal(createdPayload.trackingNumber, 'TRK-100051');
    assert.equal(createdPayload.customerPoNumber, 'PO-2026-X');
    assert.equal(createdPayload.totalAmount, 1500);
    assert.equal(createdPayload.locations.create.length, 2);
  });

  it('creates outsourced order with linked vendorId and carrier details', async () => {
    let createdPayload: any = null;
    prismaState.orderCreate = async (args: any) => {
      createdPayload = args.data;
      return { id: 'ord-out-1', trackingNumber: args.data.trackingNumber, ...args.data };
    };

    const req = new Request('http://localhost:3000/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        serviceProvider: 'OUTSOURCE',
        customerId: 'c-1',
        vendorId: 'vnd-1',
        serviceProviderName: 'Almajdouie Logistics',
        externalDriverName: 'Rashid Al-Kandari',
        externalVehicleNumber: 'أ ب ت 1234',
        externalVehicleType: 'FLATBED',
        locations: [
          { address: 'Dammam Seaport Gate 2' },
          { address: 'Jubail Industrial Plant 4' },
        ],
      }),
    });
    const res = await ordersRoute.POST(req);
    assert.equal(res.status, 201);
    assert.equal(createdPayload.serviceProvider, 'OUTSOURCE');
    assert.equal(createdPayload.vendorId, 'vnd-1');
    assert.equal(createdPayload.serviceProviderName, 'Almajdouie Logistics');
    assert.equal(createdPayload.externalDriverName, 'Rashid Al-Kandari');
    assert.equal(createdPayload.externalVehicleNumber, 'أ ب ت 1234');
    assert.equal(createdPayload.externalVehicleType, 'FLATBED');
    assert.equal(createdPayload.assignedDriverId, null);
    assert.equal(createdPayload.assignedVehicleId, null);
  });
});

describe('API /api/orders PATCH', () => {
  beforeEach(() => {
    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };
    prismaState.orderFindUnique = async () => ({ id: 'ord-1', status: 'PENDING', serviceProvider: 'COMPANY' });
    prismaState.orderUpdate = async (args: any) => ({ id: args.where.id, ...args.data });
  });

  it('returns 400 when order id is missing', async () => {
    const req = new Request('http://localhost:3000/api/orders', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'DELIVERED' }),
    });
    const res = await ordersRoute.PATCH(req);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'Order ID is required');
  });

  it('returns 404 when order is not found', async () => {
    prismaState.orderFindUnique = async () => null;
    const req = new Request('http://localhost:3000/api/orders', {
      method: 'PATCH',
      body: JSON.stringify({ id: 'missing-ord' }),
    });
    const res = await ordersRoute.PATCH(req);
    assert.equal(res.status, 404);
  });

  it('updates order fields and returns updated order', async () => {
    let updateData: any = null;
    prismaState.orderUpdate = async (args: any) => {
      updateData = args.data;
      return { id: args.where.id, ...args.data };
    };

    const req = new Request('http://localhost:3000/api/orders', {
      method: 'PATCH',
      body: JSON.stringify({
        id: 'ord-1',
        status: 'DELIVERED',
        totalAmount: 2200,
        podStatus: 'VERIFIED',
      }),
    });
    const res = await ordersRoute.PATCH(req);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'DELIVERED');
    assert.equal(updateData.totalAmount, 2200);
    assert.equal(updateData.podStatus, 'VERIFIED');
  });

  it('updates vendorId on outsource orders and clears vendorId when switching to company fleet', async () => {
    let updateData: any = null;
    prismaState.orderFindUnique = async () => ({ id: 'ord-1', status: 'PENDING', serviceProvider: 'OUTSOURCE', vendorId: 'vnd-1' });
    prismaState.orderUpdate = async (args: any) => {
      updateData = args.data;
      return { id: args.where.id, ...args.data };
    };

    const reqOutsource = new Request('http://localhost:3000/api/orders', {
      method: 'PATCH',
      body: JSON.stringify({
        id: 'ord-1',
        serviceProvider: 'OUTSOURCE',
        vendorId: 'vnd-2',
        serviceProviderName: 'Bahri Logistics',
      }),
    });
    const resOutsource = await ordersRoute.PATCH(reqOutsource);
    assert.equal(resOutsource.status, 200);
    assert.equal(updateData.vendorId, 'vnd-2');
    assert.equal(updateData.serviceProviderName, 'Bahri Logistics');

    const reqCompany = new Request('http://localhost:3000/api/orders', {
      method: 'PATCH',
      body: JSON.stringify({
        id: 'ord-1',
        serviceProvider: 'COMPANY',
        assignedDriverId: 'd-1',
        assignedVehicleId: 'v-1',
      }),
    });
    const resCompany = await ordersRoute.PATCH(reqCompany);
    assert.equal(resCompany.status, 200);
    assert.equal(updateData.serviceProvider, 'COMPANY');
    assert.equal(updateData.vendorId, null);
    assert.equal(updateData.serviceProviderName, null);
  });
});
