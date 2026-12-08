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
const kpiReportRoute = jiti(path.join(webRoot, 'app/api/admin/kpi-report/route.ts')) as typeof import('@/app/api/admin/kpi-report/route');

describe('API /api/admin/kpi-report GET', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.customerFindUnique = async () => null;
    prismaState.customerFindMany = async () => [];
    prismaState.orderFindMany = async () => [];
    prismaState.platformSettingsFindUnique = async () => null;
  });

  it('rejects unauthenticated and non-admin callers with 401 and 403', async () => {
    const unauthRes = await kpiReportRoute.GET(
      new Request('http://localhost:3000/api/admin/kpi-report')
    );
    assert.equal(unauthRes.status, 401);

    sessionState.currentSession = {
      userId: 'drv-1',
      role: 'DRIVER',
      email: 'driver@mmt.sa',
    };
    const driverRes = await kpiReportRoute.GET(
      new Request('http://localhost:3000/api/admin/kpi-report')
    );
    assert.equal(driverRes.status, 403);
  });

  it('validates custom dates with 400 and unknown customers with 404', async () => {
    sessionState.currentSession = {
      userId: 'adm-1',
      role: 'ADMIN',
      email: 'admin@mmt.sa',
    };

    const badDatesRes = await kpiReportRoute.GET(
      new Request('http://localhost:3000/api/admin/kpi-report?preset=CUSTOM&from=2026-12-15&to=2026-12-01')
    );
    assert.equal(badDatesRes.status, 400);

    const missingCustomerRes = await kpiReportRoute.GET(
      new Request('http://localhost:3000/api/admin/kpi-report?customerId=missing-cus')
    );
    assert.equal(missingCustomerRes.status, 404);
  });

  it('returns client-scoped and all-clients KPI reports with toggleable financials', async () => {
    sessionState.currentSession = {
      userId: 'adm-1',
      role: 'ADMIN',
      email: 'admin@mmt.sa',
    };

    const sampleCustomer = {
      id: 'cus-10',
      accountNumber: 'CUS-010',
      companyName: 'Red Sea Dairy',
      companyNameAr: null,
      contactPerson: 'Fahad',
      email: 'fahad@redseadairy.sa',
      phone: '0500001122',
      whatsapp: '+966500001122',
      crNumber: '1010101010',
    };

    prismaState.customerFindUnique = async (args) =>
      args?.where?.id === 'cus-10' ? { id: 'cus-10' } : null;
    prismaState.customerFindMany = async () => [sampleCustomer];
    prismaState.orderFindMany = async () => [
      {
        id: 'ord-100',
        trackingNumber: 'TRK-5001',
        waybillNumber: 'WB-5001',
        status: 'DELIVERED',
        orderDate: new Date('2026-12-02T08:00:00.000Z'),
        scheduledDelivery: new Date('2026-12-03T12:00:00.000Z'),
        actualPickup: new Date('2026-12-02T09:00:00.000Z'),
        actualDelivery: new Date('2026-12-03T10:00:00.000Z'),
        deliveryDurationHours: 25,
        pickupCity: 'Riyadh',
        dropoffCity: 'Dammam',
        cargoType: 'COLD_CHAIN',
        weightKg: 8000,
        volumeCbm: 30,
        pallets: 16,
        podStatus: 'DELIVERED',
        receiver: 'Omar',
        totalAmount: 5500,
        currency: 'SAR',
        paymentStatus: 'PAID',
        customer: { id: 'cus-10', companyName: 'Red Sea Dairy', accountNumber: 'CUS-010' },
        locations: [],
      },
    ];

    const operationalRes = await kpiReportRoute.GET(
      new Request(
        'http://localhost:3000/api/admin/kpi-report?customerId=cus-10&preset=CUSTOM&from=2026-12-01&to=2026-12-31&includeFinancials=false'
      )
    );
    assert.equal(operationalRes.status, 200);
    const operationalBody = await operationalRes.json();
    assert.equal(operationalBody.report.scope, 'CUSTOMER');
    assert.equal(operationalBody.report.customer.companyName, 'Red Sea Dairy');
    assert.equal(operationalBody.report.financials, null);
    assert.equal(operationalBody.report.summary.onTimeRatePercent, 100);
    assert.equal(operationalBody.customers.length, 1);

    const allWithFinancialsRes = await kpiReportRoute.GET(
      new Request(
        'http://localhost:3000/api/admin/kpi-report?customerId=ALL&preset=CUSTOM&from=2026-12-01&to=2026-12-31&includeFinancials=true'
      )
    );
    assert.equal(allWithFinancialsRes.status, 200);
    const allBody = await allWithFinancialsRes.json();
    assert.equal(allBody.report.scope, 'ALL_CLIENTS');
    assert.equal(allBody.report.customer, null);
    assert.equal(allBody.report.financials.totalBilledAmount, 5500);
  });
});
