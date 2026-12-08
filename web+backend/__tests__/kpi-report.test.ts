import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import type { KpiOrderSource } from '@/lib/kpi-report';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  alias: { '@': webRoot },
});

const kpiReportLib = jiti(path.join(webRoot, 'lib/kpi-report.ts')) as typeof import('@/lib/kpi-report');

function buildOrder(overrides: Partial<KpiOrderSource> = {}): KpiOrderSource {
  return {
    id: 'ord-1',
    trackingNumber: 'TRK-1001',
    waybillNumber: 'WB-1001',
    status: 'DELIVERED',
    orderDate: '2026-12-01T08:00:00.000Z',
    scheduledDelivery: '2026-12-02T14:00:00.000Z',
    actualPickup: '2026-12-01T10:00:00.000Z',
    actualDelivery: '2026-12-02T12:00:00.000Z',
    pickupCity: 'Riyadh',
    dropoffCity: 'Jeddah',
    cargoType: 'COLD_CHAIN',
    weightKg: 4500,
    volumeCbm: 18,
    pallets: 10,
    podStatus: 'DELIVERED',
    receiver: 'Tariq',
    totalAmount: 3200,
    currency: 'SAR',
    paymentStatus: 'PAID',
    ...overrides,
  };
}

describe('lib/kpi-report: date range and SLA evaluators', () => {
  it('resolves preset and custom date ranges and rejects invalid or reversed dates', () => {
    const fixedNow = new Date('2026-12-15T10:00:00.000Z');

    const thisMonth = kpiReportLib.resolveKpiDateRange({ preset: 'THIS_MONTH', now: fixedNow });
    assert.equal(thisMonth.ok, true);
    if (thisMonth.ok) {
      assert.equal(thisMonth.period.from, '2026-12-01');
      assert.equal(thisMonth.period.to, '2026-12-15');
    }

    const lastMonth = kpiReportLib.resolveKpiDateRange({ preset: 'LAST_MONTH', now: fixedNow });
    assert.equal(lastMonth.ok, true);
    if (lastMonth.ok) {
      assert.equal(lastMonth.period.from, '2026-11-01');
      assert.equal(lastMonth.period.to, '2026-11-30');
    }

    const customValid = kpiReportLib.resolveKpiDateRange({
      preset: 'CUSTOM',
      from: '2026-10-01',
      to: '2026-10-31',
      now: fixedNow,
    });
    assert.equal(customValid.ok, true);

    assert.equal(
      kpiReportLib.resolveKpiDateRange({
        preset: 'CUSTOM',
        from: '2026-12-20',
        to: '2026-12-01',
      }).ok,
      false
    );
    assert.equal(
      kpiReportLib.resolveKpiDateRange({
        preset: 'CUSTOM',
        from: '2026-02-31',
        to: '2026-03-05',
      }).ok,
      false
    );
  });

  it('computes transit hours, SLA timeliness, and POD compliance accurately', () => {
    const onTimeOrder = buildOrder();
    assert.equal(kpiReportLib.computeOrderTransitHours(onTimeOrder), 26);
    assert.equal(kpiReportLib.evaluateOrderSlaStatus(onTimeOrder), 'ON_TIME');
    assert.equal(kpiReportLib.isOrderPodCompliant(onTimeOrder), true);

    const lateOrder = buildOrder({
      actualDelivery: '2026-12-02T18:00:00.000Z',
      deliveryDurationHours: 32.4,
      podStatus: null,
      receiver: null,
      attachmentReferences: JSON.stringify([
        { taskType: 'DROPOFF', photoUrl: '/api/storage?key=pod.jpg' },
      ]),
    });
    assert.equal(kpiReportLib.computeOrderTransitHours(lateOrder), 32.4);
    assert.equal(kpiReportLib.evaluateOrderSlaStatus(lateOrder), 'LATE');
    assert.equal(kpiReportLib.isOrderPodCompliant(lateOrder), true);

    const unscheduledOrder = buildOrder({
      scheduledDelivery: null,
      actualDelivery: null,
      podStatus: null,
      receiver: null,
      attachmentReferences: null,
    });
    assert.equal(kpiReportLib.computeOrderTransitHours(unscheduledOrder), null);
    assert.equal(kpiReportLib.evaluateOrderSlaStatus(unscheduledOrder), 'UNSCHEDULED');
    assert.equal(kpiReportLib.isOrderPodCompliant(unscheduledOrder), false);
  });
});

describe('lib/kpi-report: aggregation, CSV export, and client messaging', () => {
  it('aggregates operational KPIs, lane and cargo breakdowns, and hides financials unless enabled', () => {
    const periodResult = kpiReportLib.resolveKpiDateRange({
      preset: 'CUSTOM',
      from: '2026-12-01',
      to: '2026-12-31',
    });
    assert.equal(periodResult.ok, true);
    if (!periodResult.ok) return;

    const orders: KpiOrderSource[] = [
      buildOrder({ id: 'o1', trackingNumber: 'TRK-1', totalAmount: 2000, paymentStatus: 'PAID' }),
      buildOrder({
        id: 'o2',
        trackingNumber: 'TRK-2',
        actualDelivery: '2026-12-03T10:00:00.000Z',
        podStatus: null,
        receiver: null,
        totalAmount: 1500,
        paymentStatus: 'UNPAID',
        locations: [
          { type: 'PICKUP', city: 'Dammam' },
          { type: 'DROPOFF', city: 'Riyadh' },
        ],
        cargoType: 'GENERAL',
      }),
      buildOrder({
        id: 'o3',
        trackingNumber: 'TRK-3',
        status: 'IN_TRANSIT',
        actualDelivery: null,
        totalAmount: 1000,
        paymentStatus: 'UNPAID',
      }),
      buildOrder({
        id: 'o4',
        trackingNumber: 'TRK-4',
        status: 'CANCELLED',
        actualDelivery: null,
        totalAmount: 9999,
      }),
    ];

    const customer = {
      id: 'cus-1',
      accountNumber: 'CUS-001',
      companyName: 'Almarai Food Co.',
      contactPerson: 'Sami',
      email: 'ops@almarai.sa',
      phone: '0501234567',
      whatsapp: '+966 50 123 4567',
    };

    const operationalOnly = kpiReportLib.aggregateClientKpiReport(orders, {
      customer,
      period: periodResult.period,
      includeFinancials: false,
    });

    assert.equal(operationalOnly.financials, null);
    assert.equal(operationalOnly.summary.totalOrders, 4);
    assert.equal(operationalOnly.summary.deliveredOrders, 2);
    assert.equal(operationalOnly.summary.cancelledOrders, 1);
    assert.equal(operationalOnly.summary.completionRatePercent, 66.7);
    assert.equal(operationalOnly.summary.onTimeRatePercent, 50);
    assert.equal(operationalOnly.summary.podCompliancePercent, 50);
    assert.equal(operationalOnly.laneBreakdown.length, 2);
    assert.equal(operationalOnly.cargoBreakdown.length, 2);
    assert.equal(operationalOnly.shipments[0].totalAmount, undefined);

    const withFinancials = kpiReportLib.aggregateClientKpiReport(orders, {
      customer,
      period: periodResult.period,
      includeFinancials: true,
    });
    assert.equal(withFinancials.financials?.totalBilledAmount, 4500);
    assert.equal(withFinancials.financials?.paidAmount, 2000);
    assert.equal(withFinancials.financials?.unpaidAmount, 2500);
    assert.equal(withFinancials.financials?.collectionRatePercent, 44.4);
    assert.equal(withFinancials.shipments[0].totalAmount, 2000);
  });

  it('builds formula-safe CSV exports, text summaries, mailto links, and WhatsApp URLs', () => {
    const periodResult = kpiReportLib.resolveKpiDateRange({
      preset: 'THIS_MONTH',
      now: new Date('2026-12-10T00:00:00.000Z'),
    });
    assert.equal(periodResult.ok, true);
    if (!periodResult.ok) return;

    const report = kpiReportLib.aggregateClientKpiReport(
      [buildOrder({ trackingNumber: '=CMD()' })],
      {
        customer: null,
        period: periodResult.period,
        includeFinancials: true,
      }
    );

    const csv = kpiReportLib.buildKpiCsvContent(report);
    assert.match(csv, /Tracking Number,Waybill Number/);
    assert.match(csv, /'=CMD\(\)/);
    assert.match(csv, /Amount,Currency,Payment Status/);

    const summaryText = kpiReportLib.buildClientKpiSummaryText(report, 'MMT Logistics', 'Strong week');
    assert.match(summaryText, /On-Time Delivery SLA: 100%/);
    assert.match(summaryText, /Notes: Strong week/);

    const mailHref = kpiReportLib.buildKpiMailtoHref('client@example.com', 'KPI Report', summaryText);
    assert.ok(mailHref?.startsWith('mailto:client%40example.com?subject='));
    assert.equal(kpiReportLib.buildKpiMailtoHref('', 'KPI', summaryText), null);

    const whatsappHref = kpiReportLib.buildKpiWhatsAppHref('0501234567', summaryText);
    assert.ok(whatsappHref?.startsWith('https://wa.me/966501234567?text='));
    assert.equal(kpiReportLib.buildKpiWhatsAppHref('123', summaryText), null);
  });
});
