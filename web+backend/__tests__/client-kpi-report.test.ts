import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ClientKpiReportData } from '@/lib/kpi-report';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  jsx: true,
  alias: { '@': webRoot },
});

const ClientKpiReportDocument = jiti(path.join(webRoot, 'components/ClientKpiReportDocument.tsx'))
  .default as React.ComponentType<{
  report: ClientKpiReportData;
  companyName?: string;
  executiveNote?: string;
}>;

function buildSampleReport(includeFinancials: boolean, isEmpty = false): ClientKpiReportData {
  return {
    scope: 'CUSTOMER',
    customer: {
      id: 'cus-1',
      accountNumber: 'CUS-001',
      companyName: 'Almarai Food Co.',
      contactPerson: 'Sami Al-Harbi',
      email: 'sami@almarai.sa',
      phone: '0501234567',
      crNumber: '1010101010',
    },
    period: {
      preset: 'THIS_MONTH',
      from: '2026-12-01',
      to: '2026-12-31',
      fromIso: '2026-12-01T00:00:00.000Z',
      toIso: '2026-12-31T23:59:59.999Z',
      label: 'December 2026',
    },
    includeFinancials,
    generatedAt: '2026-12-15T00:00:00.000Z',
    summary: isEmpty
      ? {
          totalOrders: 0,
          deliveredOrders: 0,
          inTransitOrders: 0,
          pendingOrders: 0,
          cancelledOrders: 0,
          completionRatePercent: 0,
          onTimeEvaluatedCount: 0,
          onTimeDeliveredCount: 0,
          onTimeRatePercent: null,
          podCompliantCount: 0,
          podCompliancePercent: 0,
          averageTransitHours: null,
          totalWeightKg: 0,
          totalVolumeCbm: 0,
          totalPallets: 0,
        }
      : {
          totalOrders: 10,
          deliveredOrders: 9,
          inTransitOrders: 1,
          pendingOrders: 0,
          cancelledOrders: 0,
          completionRatePercent: 90,
          onTimeEvaluatedCount: 8,
          onTimeDeliveredCount: 7,
          onTimeRatePercent: 87.5,
          podCompliantCount: 9,
          podCompliancePercent: 100,
          averageTransitHours: 14.2,
          totalWeightKg: 42000,
          totalVolumeCbm: 120,
          totalPallets: 80,
        },
    financials: includeFinancials
      ? {
          currency: 'SAR',
          totalBilledAmount: 25000,
          paidAmount: 20000,
          unpaidAmount: 5000,
          collectionRatePercent: 80,
        }
      : null,
    laneBreakdown: isEmpty
      ? []
      : [
          {
            laneLabel: 'Riyadh → Jeddah',
            orderCount: 10,
            deliveredCount: 9,
            onTimeCount: 7,
            onTimeRatePercent: 87.5,
            averageTransitHours: 14.2,
            totalWeightKg: 42000,
          },
        ],
    cargoBreakdown: isEmpty
      ? []
      : [
          {
            cargoType: 'COLD_CHAIN',
            orderCount: 10,
            sharePercent: 100,
            totalWeightKg: 42000,
            totalPallets: 80,
          },
        ],
    trendBuckets: isEmpty
      ? []
      : [
          {
            bucketKey: '2026-12-01',
            label: 'Dec 1',
            totalCount: 10,
            deliveredCount: 9,
            onTimeCount: 7,
          },
        ],
    shipments: isEmpty
      ? []
      : [
          {
            id: 'ord-1',
            trackingNumber: 'TRK-8888',
            waybillNumber: 'WB-8888',
            customerName: 'Almarai Food Co.',
            orderDate: '2026-12-02T00:00:00.000Z',
            route: 'Riyadh → Jeddah',
            cargoType: 'COLD_CHAIN',
            weightKg: 4200,
            pallets: 8,
            scheduledDelivery: '2026-12-03T12:00:00.000Z',
            actualDelivery: '2026-12-03T10:00:00.000Z',
            transitHours: 14.2,
            slaStatus: 'ON_TIME',
            podVerified: true,
            status: 'DELIVERED',
            ...(includeFinancials
              ? { totalAmount: 2500, currency: 'SAR', paymentStatus: 'PAID' }
              : {}),
          },
        ],
  };
}

describe('components/ClientKpiReportDocument', () => {
  it('renders branded operational SLA metrics, lanes, cargo mix, and executive remarks without billing when hidden', () => {
    const html = renderToStaticMarkup(
      React.createElement(ClientKpiReportDocument, {
        report: buildSampleReport(false),
        companyName: 'MMT Logistics',
        executiveNote: 'Zero temperature deviations',
      })
    );

    assert.match(html, /CLIENT PERFORMANCE &amp; SLA KPI REPORT/);
    assert.match(html, /Almarai Food Co\./);
    assert.match(html, /87\.5%/);
    assert.match(html, /100%/);
    assert.match(html, /Riyadh → Jeddah/);
    assert.match(html, /COLD_CHAIN/);
    assert.match(html, /TRK-8888/);
    assert.match(html, /Zero temperature deviations/);
    assert.doesNotMatch(html, /Billing &amp; Collection Summary/);
  });

  it('renders billing summary when financials are included and empty state cleanly', () => {
    const htmlWithBilling = renderToStaticMarkup(
      React.createElement(ClientKpiReportDocument, {
        report: buildSampleReport(true),
      })
    );
    assert.match(htmlWithBilling, /Billing &amp; Collection Summary/);
    assert.match(htmlWithBilling, /25,000 SAR/);

    const emptyHtml = renderToStaticMarkup(
      React.createElement(ClientKpiReportDocument, {
        report: buildSampleReport(false, true),
      })
    );
    assert.match(emptyHtml, /No shipments recorded in this reporting period/);
  });
});
