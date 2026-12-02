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

const meRoute = jiti(path.join(webRoot, 'app/api/driver/me/route.ts')) as typeof import('@/app/api/driver/me/route');
const locationRoute = jiti(path.join(webRoot, 'app/api/driver/location/route.ts')) as typeof import('@/app/api/driver/location/route');
const inspectionRoute = jiti(path.join(webRoot, 'app/api/driver/vehicle/inspection/route.ts')) as typeof import('@/app/api/driver/vehicle/inspection/route');
const odometerRoute = jiti(path.join(webRoot, 'app/api/driver/vehicle/odometer/route.ts')) as typeof import('@/app/api/driver/vehicle/odometer/route');

describe('API /api/driver/me', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.userFindUnique = async () => null;
  });

  it('returns 401 when unauthenticated or role is not DRIVER or ADMIN', async () => {
    const unauthReq = new Request('http://localhost:3000/api/driver/me');
    const res1 = await meRoute.GET(unauthReq);
    assert.equal(res1.status, 401);

    sessionState.currentSession = { userId: 'u1', role: 'CUSTOMER' };
    const res2 = await meRoute.GET(unauthReq);
    assert.equal(res2.status, 401);
  });

  it('returns 404 when user is not found in database', async () => {
    sessionState.currentSession = { userId: 'u-missing', role: 'DRIVER' };
    prismaState.userFindUnique = async () => null;

    const res = await meRoute.GET(new Request('http://localhost:3000/api/driver/me'));
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.error, 'User not found');
  });

  it('returns driver and user profile when authenticated', async () => {
    sessionState.currentSession = { userId: 'u-drv', role: 'DRIVER', driverId: 'd-1' };
    prismaState.userFindUnique = async (args: any) => {
      assert.equal(args.where.id, 'u-drv');
      return {
        id: 'u-drv',
        email: 'driver@example.com',
        role: 'DRIVER',
        driverId: 'd-1',
        driver: {
          id: 'd-1',
          firstName: 'Ahmed',
          lastName: 'Ali',
          primaryVehicle: {
            id: 'v-1',
            licensePlate: 'ABC 1234',
            vehicleDocuments: [],
          },
          documents: [],
        },
      };
    };

    const res = await meRoute.GET(new Request('http://localhost:3000/api/driver/me'));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.user.email, 'driver@example.com');
    assert.equal(body.driver.firstName, 'Ahmed');
    assert.equal(body.driver.primaryVehicle.licensePlate, 'ABC 1234');
  });
});

describe('API /api/driver/location', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.userFindUnique = async () => null;
    prismaState.driverUpdate = async (args: any) => ({ id: args.where.id, ...args.data });
    prismaState.driverFindMany = async () => [];
  });

  it('POST returns 401 when unauthenticated', async () => {
    const req = new Request('http://localhost:3000/api/driver/location', {
      method: 'POST',
      body: JSON.stringify({ latitude: 24.7136, longitude: 46.6753 }),
    });
    const res = await locationRoute.POST(req);
    assert.equal(res.status, 401);
  });

  it('POST returns 400 when latitude or longitude is missing', async () => {
    sessionState.currentSession = { userId: 'u-1', role: 'DRIVER', driverId: 'd-1' };
    const req = new Request('http://localhost:3000/api/driver/location', {
      method: 'POST',
      body: JSON.stringify({ latitude: 24.7136 }),
    });
    const res = await locationRoute.POST(req);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'Latitude and longitude are required');
  });

  it('POST returns 400 when driver cannot be resolved', async () => {
    sessionState.currentSession = { userId: 'u-1', role: 'DRIVER' };
    prismaState.userFindUnique = async () => ({ driverId: null });

    const req = new Request('http://localhost:3000/api/driver/location', {
      method: 'POST',
      body: JSON.stringify({ latitude: 24.7136, longitude: 46.6753 }),
    });
    const res = await locationRoute.POST(req);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'No associated driver account');
  });

  it('POST updates driver location with coordinates, speed, and heading', async () => {
    sessionState.currentSession = { userId: 'u-1', role: 'DRIVER', driverId: 'd-1' };
    let updatePayload: any = null;
    prismaState.driverUpdate = async (args: any) => {
      updatePayload = args;
      return {
        id: args.where.id,
        currentLatitude: args.data.currentLatitude,
        currentLongitude: args.data.currentLongitude,
        lastLocationUpdate: args.data.lastLocationUpdate,
      };
    };

    const req = new Request('http://localhost:3000/api/driver/location', {
      method: 'POST',
      body: JSON.stringify({ latitude: '24.7136', longitude: '46.6753', speed: '65.5', heading: '180' }),
    });
    const res = await locationRoute.POST(req);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(updatePayload.where.id, 'd-1');
    assert.equal(updatePayload.data.currentLatitude, 24.7136);
    assert.equal(updatePayload.data.currentLongitude, 46.6753);
    assert.equal(updatePayload.data.speed, 65.5);
    assert.equal(updatePayload.data.heading, 180);
  });

  it('GET returns 401 when unauthenticated and returns driver locations when authenticated', async () => {
    const unauthReq = new Request('http://localhost:3000/api/driver/location');
    const res1 = await locationRoute.GET(unauthReq);
    assert.equal(res1.status, 401);

    sessionState.currentSession = { userId: 'admin-1', role: 'ADMIN' };
    prismaState.driverFindMany = async () => [
      {
        id: 'd-1',
        employeeId: 'EMP-01',
        firstName: 'Ahmed',
        lastName: 'Ali',
        currentLatitude: 24.71,
        currentLongitude: 46.67,
        status: 'ACTIVE',
      },
    ];

    const res2 = await locationRoute.GET(new Request('http://localhost:3000/api/driver/location'));
    assert.equal(res2.status, 200);
    const body = await res2.json();
    assert.ok(Array.isArray(body.drivers));
    assert.equal(body.drivers.length, 1);
    assert.equal(body.drivers[0].firstName, 'Ahmed');
  });
});

describe('API /api/driver/vehicle/inspection & odometer', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.userFindUnique = async () => null;
    prismaState.driverFindUnique = async () => null;
    prismaState.vehicleUpdate = async (args: any) => ({ id: args.where.id, ...args.data });
    prismaState.vehicleInspectionCreate = async (args: any) => ({ id: 'insp-1', ...args.data });
  });

  it('inspection returns 401 when unauthenticated', async () => {
    const req = new Request('http://localhost:3000/api/driver/vehicle/inspection', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const res = await inspectionRoute.POST(req);
    assert.equal(res.status, 401);
  });

  it('inspection returns 404 when driver profile is missing and 400 when no vehicle is assigned', async () => {
    sessionState.currentSession = { userId: 'u-1', role: 'DRIVER' };
    prismaState.userFindUnique = async () => ({ driverId: null });

    const req1 = new Request('http://localhost:3000/api/driver/vehicle/inspection', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const res1 = await inspectionRoute.POST(req1);
    assert.equal(res1.status, 404);

    sessionState.currentSession = { userId: 'u-1', role: 'DRIVER', driverId: 'd-1' };
    prismaState.driverFindUnique = async () => ({ id: 'd-1', primaryVehicle: null });
    const req2 = new Request('http://localhost:3000/api/driver/vehicle/inspection', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const res2 = await inspectionRoute.POST(req2);
    assert.equal(res2.status, 400);
    const body2 = await res2.json();
    assert.equal(body2.error, 'No vehicle assigned to this driver');
  });

  it('inspection records checklist, updates higher odometer, and returns 201', async () => {
    sessionState.currentSession = { userId: 'u-1', role: 'DRIVER', driverId: 'd-1' };
    prismaState.driverFindUnique = async () => ({
      id: 'd-1',
      firstName: 'Tariq',
      lastName: 'Hassan',
      employeeId: 'DRV-88',
      primaryVehicle: { id: 'veh-99', currentOdometerKm: 12000 },
    });

    let savedInspection: any = null;
    let updatedVehicle: any = null;
    prismaState.vehicleInspectionCreate = async (args: any) => {
      savedInspection = args.data;
      return { id: 'insp-10', ...args.data };
    };
    prismaState.vehicleUpdate = async (args: any) => {
      updatedVehicle = args;
      return { id: args.where.id, ...args.data };
    };

    const req = new Request('http://localhost:3000/api/driver/vehicle/inspection', {
      method: 'POST',
      body: JSON.stringify({
        inspectionType: 'PRE_TRIP',
        checklist: { tires: 'pass', brakes: 'pass', lights: 'pass' },
        odometerKm: '12500',
        notes: 'Ready for departure',
      }),
    });
    const res = await inspectionRoute.POST(req);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(savedInspection.vehicleId, 'veh-99');
    assert.equal(savedInspection.inspectedBy, 'Tariq Hassan (DRV-88)');
    assert.equal(savedInspection.overallResult, 'PASS');
    assert.equal(savedInspection.odometerKm, 12500);
    assert.equal(updatedVehicle.data.currentOdometerKm, 12500);
  });

  it('odometer PATCH validates reading and updates vehicle', async () => {
    sessionState.currentSession = { userId: 'u-1', role: 'DRIVER', driverId: 'd-1' };
    prismaState.driverFindUnique = async () => ({
      id: 'd-1',
      primaryVehicle: { id: 'veh-99', currentOdometerKm: 12000 },
    });

    // Invalid odometer
    const reqInvalid = new Request('http://localhost:3000/api/driver/vehicle/odometer', {
      method: 'PATCH',
      body: JSON.stringify({ odometerKm: 'not-a-number' }),
    });
    const res1 = await odometerRoute.PATCH(reqInvalid);
    assert.equal(res1.status, 400);

    // Valid odometer
    let vehicleSaved: any = null;
    prismaState.vehicleUpdate = async (args: any) => {
      vehicleSaved = args;
      return { id: args.where.id, currentOdometerKm: args.data.currentOdometerKm, lastOdometerUpdate: new Date() };
    };

    const reqValid = new Request('http://localhost:3000/api/driver/vehicle/odometer', {
      method: 'PATCH',
      body: JSON.stringify({ odometerKm: 12850 }),
    });
    const res2 = await odometerRoute.PATCH(reqValid);
    assert.equal(res2.status, 200);
    const body2 = await res2.json();
    assert.equal(body2.success, true);
    assert.equal(vehicleSaved.data.currentOdometerKm, 12850);
  });
});
