import { parseOrderAttachmentProofs } from '@/lib/order-proofs';

export type KpiDatePreset =
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'LAST_30_DAYS'
  | 'LAST_90_DAYS'
  | 'YEAR_TO_DATE'
  | 'CUSTOM';

export type KpiSlaStatus = 'ON_TIME' | 'LATE' | 'UNSCHEDULED';

export interface KpiPeriodInfo {
  preset: KpiDatePreset;
  from: string;
  to: string;
  fromIso: string;
  toIso: string;
  label: string;
}

export interface KpiCustomerSummary {
  id: string;
  accountNumber: string;
  companyName: string;
  companyNameAr?: string | null;
  contactPerson: string;
  email: string;
  phone: string;
  whatsapp?: string | null;
  crNumber?: string | null;
}

export interface KpiLocationSource {
  type?: string | null;
  city?: string | null;
  address?: string | null;
}

export interface KpiOrderSource {
  id: string;
  trackingNumber: string;
  waybillNumber?: string | null;
  status: string;
  orderDate: Date | string;
  scheduledPickup?: Date | string | null;
  scheduledDelivery?: Date | string | null;
  actualPickup?: Date | string | null;
  actualDelivery?: Date | string | null;
  deliveryDurationHours?: number | null;
  pickupCity?: string | null;
  dropoffCity?: string | null;
  pickupLocation?: string | null;
  dropoffLocation?: string | null;
  cargoType?: string | null;
  weightKg?: number | null;
  volumeCbm?: number | null;
  pallets?: number | null;
  receiver?: string | null;
  podStatus?: string | null;
  attachmentReferences?: string | null;
  totalAmount?: number | null;
  currency?: string | null;
  paymentStatus?: string | null;
  customer?: {
    id: string;
    companyName: string;
    accountNumber: string;
  } | null;
  locations?: KpiLocationSource[] | null;
}

export interface KpiFinancialSummary {
  currency: string;
  totalBilledAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  collectionRatePercent: number;
}

export interface KpiLaneBreakdownRow {
  laneLabel: string;
  orderCount: number;
  deliveredCount: number;
  onTimeCount: number;
  onTimeRatePercent: number | null;
  averageTransitHours: number | null;
  totalWeightKg: number;
}

export interface KpiCargoBreakdownRow {
  cargoType: string;
  orderCount: number;
  sharePercent: number;
  totalWeightKg: number;
  totalPallets: number;
}

export interface KpiTrendBucket {
  bucketKey: string;
  label: string;
  totalCount: number;
  deliveredCount: number;
  onTimeCount: number;
}

export interface KpiShipmentRow {
  id: string;
  trackingNumber: string;
  waybillNumber: string | null;
  customerName: string;
  orderDate: string;
  route: string;
  cargoType: string;
  weightKg: number | null;
  pallets: number | null;
  scheduledDelivery: string | null;
  actualDelivery: string | null;
  transitHours: number | null;
  slaStatus: KpiSlaStatus;
  podVerified: boolean;
  status: string;
  totalAmount?: number | null;
  currency?: string | null;
  paymentStatus?: string | null;
}

export interface ClientKpiReportData {
  scope: 'CUSTOMER' | 'ALL_CLIENTS';
  customer: KpiCustomerSummary | null;
  period: KpiPeriodInfo;
  includeFinancials: boolean;
  generatedAt: string;
  summary: {
    totalOrders: number;
    deliveredOrders: number;
    inTransitOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    completionRatePercent: number;
    onTimeEvaluatedCount: number;
    onTimeDeliveredCount: number;
    onTimeRatePercent: number | null;
    podCompliantCount: number;
    podCompliancePercent: number;
    averageTransitHours: number | null;
    totalWeightKg: number;
    totalVolumeCbm: number;
    totalPallets: number;
  };
  financials: KpiFinancialSummary | null;
  laneBreakdown: KpiLaneBreakdownRow[];
  cargoBreakdown: KpiCargoBreakdownRow[];
  trendBuckets: KpiTrendBucket[];
  shipments: KpiShipmentRow[];
}

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;
const DAY_IN_MILLISECONDS = 24 * MILLISECONDS_PER_HOUR;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const VALID_PRESETS: readonly KpiDatePreset[] = [
  'THIS_MONTH',
  'LAST_MONTH',
  'LAST_30_DAYS',
  'LAST_90_DAYS',
  'YEAR_TO_DATE',
  'CUSTOM',
];

function formatDateKeyUtc(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildUtcDayStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function buildUtcDayEnd(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

function parseDateOnlyUtc(value?: string | null): Date | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!DATE_ONLY_PATTERN.test(trimmed)) {
    return null;
  }
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return formatDateKeyUtc(parsed) === trimmed ? parsed : null;
}

function toValidDate(value?: Date | string | null): Date | null {
  if (!value) {
    return null;
  }
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizePreset(rawPreset?: string | null): KpiDatePreset {
  if (!rawPreset) {
    return 'THIS_MONTH';
  }
  const upper = rawPreset.trim().toUpperCase();
  if (VALID_PRESETS.includes(upper as KpiDatePreset)) {
    return upper as KpiDatePreset;
  }
  return 'THIS_MONTH';
}

export function resolveKpiDateRange(params: {
  preset?: string | null;
  from?: string | null;
  to?: string | null;
  now?: Date;
}): { ok: true; period: KpiPeriodInfo } | { ok: false; error: string } {
  const referenceNow = params.now ?? new Date();
  const preset = normalizePreset(params.preset);

  let startDate: Date;
  let endDate: Date;
  let label: string;

  if (preset === 'CUSTOM') {
    const parsedFrom = parseDateOnlyUtc(params.from);
    const parsedTo = parseDateOnlyUtc(params.to);
    if (!parsedFrom || !parsedTo) {
      return { ok: false, error: 'Custom date range requires valid YYYY-MM-DD from and to dates' };
    }
    if (parsedFrom.getTime() > parsedTo.getTime()) {
      return { ok: false, error: 'Start date must be on or before end date' };
    }
    startDate = buildUtcDayStart(parsedFrom);
    endDate = buildUtcDayEnd(parsedTo);
    label = `${formatDateKeyUtc(startDate)} to ${formatDateKeyUtc(endDate)}`;
  } else if (preset === 'LAST_MONTH') {
    const firstOfLastMonth = new Date(
      Date.UTC(referenceNow.getUTCFullYear(), referenceNow.getUTCMonth() - 1, 1)
    );
    const endOfLastMonth = new Date(
      Date.UTC(referenceNow.getUTCFullYear(), referenceNow.getUTCMonth(), 0)
    );
    startDate = buildUtcDayStart(firstOfLastMonth);
    endDate = buildUtcDayEnd(endOfLastMonth);
    label = firstOfLastMonth.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } else if (preset === 'LAST_30_DAYS') {
    const thirtyDaysAgo = new Date(referenceNow.getTime() - 29 * DAY_IN_MILLISECONDS);
    startDate = buildUtcDayStart(thirtyDaysAgo);
    endDate = buildUtcDayEnd(referenceNow);
    label = 'Last 30 Days';
  } else if (preset === 'LAST_90_DAYS') {
    const ninetyDaysAgo = new Date(referenceNow.getTime() - 89 * DAY_IN_MILLISECONDS);
    startDate = buildUtcDayStart(ninetyDaysAgo);
    endDate = buildUtcDayEnd(referenceNow);
    label = 'Last 90 Days';
  } else if (preset === 'YEAR_TO_DATE') {
    const yearStart = new Date(Date.UTC(referenceNow.getUTCFullYear(), 0, 1));
    startDate = buildUtcDayStart(yearStart);
    endDate = buildUtcDayEnd(referenceNow);
    label = `Year to Date (${referenceNow.getUTCFullYear()})`;
  } else {
    const monthStart = new Date(Date.UTC(referenceNow.getUTCFullYear(), referenceNow.getUTCMonth(), 1));
    startDate = buildUtcDayStart(monthStart);
    endDate = buildUtcDayEnd(referenceNow);
    label = monthStart.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  return {
    ok: true,
    period: {
      preset,
      from: formatDateKeyUtc(startDate),
      to: formatDateKeyUtc(endDate),
      fromIso: startDate.toISOString(),
      toIso: endDate.toISOString(),
      label,
    },
  };
}

export function computeOrderTransitHours(order: KpiOrderSource): number | null {
  if (
    typeof order.deliveryDurationHours === 'number' &&
    Number.isFinite(order.deliveryDurationHours) &&
    order.deliveryDurationHours >= 0
  ) {
    return roundToOneDecimal(order.deliveryDurationHours);
  }

  const deliveredAt = toValidDate(order.actualDelivery);
  if (!deliveredAt) {
    return null;
  }

  const startedAt = toValidDate(order.actualPickup) ?? toValidDate(order.orderDate);
  if (!startedAt) {
    return null;
  }

  const diffHours = (deliveredAt.getTime() - startedAt.getTime()) / MILLISECONDS_PER_HOUR;
  if (diffHours < 0) {
    return null;
  }

  return roundToOneDecimal(diffHours);
}

export function evaluateOrderSlaStatus(order: KpiOrderSource): KpiSlaStatus {
  const scheduled = toValidDate(order.scheduledDelivery);
  const actual = toValidDate(order.actualDelivery);
  if (!scheduled || !actual) {
    return 'UNSCHEDULED';
  }
  return actual.getTime() <= scheduled.getTime() ? 'ON_TIME' : 'LATE';
}

export function isOrderPodCompliant(order: KpiOrderSource): boolean {
  if (order.podStatus?.trim().toUpperCase() === 'DELIVERED') {
    return true;
  }
  if (order.receiver?.trim()) {
    return true;
  }
  const proofs = parseOrderAttachmentProofs(order.attachmentReferences);
  return (
    proofs.deliveryProofs.length > 0 ||
    Boolean(proofs.receiverSignature)
  );
}

function resolveLaneEndpoints(order: KpiOrderSource): { originCity: string; destinationCity: string } {
  const locations = order.locations || [];
  const pickupLocation = locations.find((location) => location.type === 'PICKUP') || locations[0];
  const dropoffLocation =
    [...locations].reverse().find((location) => location.type === 'DROPOFF') ||
    locations[locations.length - 1];

  const originCity =
    pickupLocation?.city?.trim() ||
    order.pickupCity?.trim() ||
    pickupLocation?.address?.trim() ||
    order.pickupLocation?.trim() ||
    'Origin';

  const destinationCity =
    dropoffLocation?.city?.trim() ||
    order.dropoffCity?.trim() ||
    dropoffLocation?.address?.trim() ||
    order.dropoffLocation?.trim() ||
    'Destination';

  return { originCity, destinationCity };
}

function buildTrendBucketMeta(date: Date, useMonthlyBuckets: boolean): { key: string; label: string } {
  if (useMonthlyBuckets) {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const label = date.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    });
    return { key: `${year}-${month}`, label };
  }

  const key = formatDateKeyUtc(date);
  const label = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return { key, label };
}

export function aggregateClientKpiReport(
  orders: readonly KpiOrderSource[],
  options: {
    customer: KpiCustomerSummary | null;
    period: KpiPeriodInfo;
    includeFinancials: boolean;
    now?: Date;
  }
): ClientKpiReportData {
  const now = options.now ?? new Date();
  let deliveredOrders = 0;
  let inTransitOrders = 0;
  let pendingOrders = 0;
  let cancelledOrders = 0;
  let onTimeEvaluatedCount = 0;
  let onTimeDeliveredCount = 0;
  let podCompliantCount = 0;
  let totalTransitHours = 0;
  let transitCount = 0;
  let totalWeightKg = 0;
  let totalVolumeCbm = 0;
  let totalPallets = 0;

  let totalBilledAmount = 0;
  let paidAmount = 0;
  let unpaidAmount = 0;
  let detectedCurrency = 'SAR';

  const laneAccumulators = new Map<
    string,
    {
      orderCount: number;
      deliveredCount: number;
      slaEvaluatedCount: number;
      onTimeCount: number;
      transitSum: number;
      transitCount: number;
      totalWeightKg: number;
    }
  >();

  const cargoAccumulators = new Map<
    string,
    { orderCount: number; totalWeightKg: number; totalPallets: number }
  >();

  const trendAccumulators = new Map<
    string,
    { label: string; totalCount: number; deliveredCount: number; onTimeCount: number }
  >();

  const fromDate = new Date(options.period.fromIso);
  const toDate = new Date(options.period.toIso);
  const spanDays = Math.ceil((toDate.getTime() - fromDate.getTime()) / DAY_IN_MILLISECONDS);
  const useMonthlyBuckets = spanDays > 35;

  const shipments: KpiShipmentRow[] = [];

  for (const order of orders) {
    if (order.status === 'DELIVERED') {
      deliveredOrders += 1;
    } else if (order.status === 'IN_TRANSIT') {
      inTransitOrders += 1;
    } else if (order.status === 'CANCELLED') {
      cancelledOrders += 1;
    } else {
      pendingOrders += 1;
    }

    const weightKg = typeof order.weightKg === 'number' && Number.isFinite(order.weightKg) ? order.weightKg : 0;
    const volumeCbm = typeof order.volumeCbm === 'number' && Number.isFinite(order.volumeCbm) ? order.volumeCbm : 0;
    const pallets = typeof order.pallets === 'number' && Number.isFinite(order.pallets) ? order.pallets : 0;
    totalWeightKg += weightKg;
    totalVolumeCbm += volumeCbm;
    totalPallets += pallets;

    const slaStatus = evaluateOrderSlaStatus(order);
    if (order.status === 'DELIVERED' && slaStatus !== 'UNSCHEDULED') {
      onTimeEvaluatedCount += 1;
      if (slaStatus === 'ON_TIME') {
        onTimeDeliveredCount += 1;
      }
    }

    const podVerified = order.status === 'DELIVERED' && isOrderPodCompliant(order);
    if (podVerified) {
      podCompliantCount += 1;
    }

    const transitHours = computeOrderTransitHours(order);
    if (transitHours !== null) {
      totalTransitHours += transitHours;
      transitCount += 1;
    }

    if (options.includeFinancials && order.status !== 'CANCELLED') {
      const amount =
        typeof order.totalAmount === 'number' && Number.isFinite(order.totalAmount)
          ? order.totalAmount
          : 0;
      if (order.currency?.trim()) {
        detectedCurrency = order.currency.trim();
      }
      totalBilledAmount += amount;
      if (order.paymentStatus?.toUpperCase() === 'PAID') {
        paidAmount += amount;
      } else {
        unpaidAmount += amount;
      }
    }

    const { originCity, destinationCity } = resolveLaneEndpoints(order);
    const laneLabel = `${originCity} → ${destinationCity}`;
    const existingLane = laneAccumulators.get(laneLabel) ?? {
      orderCount: 0,
      deliveredCount: 0,
      slaEvaluatedCount: 0,
      onTimeCount: 0,
      transitSum: 0,
      transitCount: 0,
      totalWeightKg: 0,
    };
    existingLane.orderCount += 1;
    existingLane.totalWeightKg += weightKg;
    if (order.status === 'DELIVERED') {
      existingLane.deliveredCount += 1;
      if (slaStatus !== 'UNSCHEDULED') {
        existingLane.slaEvaluatedCount += 1;
        if (slaStatus === 'ON_TIME') {
          existingLane.onTimeCount += 1;
        }
      }
    }
    if (transitHours !== null) {
      existingLane.transitSum += transitHours;
      existingLane.transitCount += 1;
    }
    laneAccumulators.set(laneLabel, existingLane);

    const cargoType = order.cargoType?.trim() || 'GENERAL';
    const existingCargo = cargoAccumulators.get(cargoType) ?? {
      orderCount: 0,
      totalWeightKg: 0,
      totalPallets: 0,
    };
    existingCargo.orderCount += 1;
    existingCargo.totalWeightKg += weightKg;
    existingCargo.totalPallets += pallets;
    cargoAccumulators.set(cargoType, existingCargo);

    const parsedOrderDate = toValidDate(order.orderDate) ?? now;
    const bucketMeta = buildTrendBucketMeta(parsedOrderDate, useMonthlyBuckets);
    const existingTrend = trendAccumulators.get(bucketMeta.key) ?? {
      label: bucketMeta.label,
      totalCount: 0,
      deliveredCount: 0,
      onTimeCount: 0,
    };
    existingTrend.totalCount += 1;
    if (order.status === 'DELIVERED') {
      existingTrend.deliveredCount += 1;
      if (slaStatus === 'ON_TIME') {
        existingTrend.onTimeCount += 1;
      }
    }
    trendAccumulators.set(bucketMeta.key, existingTrend);

    const shipmentRow: KpiShipmentRow = {
      id: order.id,
      trackingNumber: order.trackingNumber,
      waybillNumber: order.waybillNumber ?? null,
      customerName: order.customer?.companyName || options.customer?.companyName || 'Client',
      orderDate: parsedOrderDate.toISOString(),
      route: laneLabel,
      cargoType,
      weightKg: order.weightKg ?? null,
      pallets: order.pallets ?? null,
      scheduledDelivery: toValidDate(order.scheduledDelivery)?.toISOString() ?? null,
      actualDelivery: toValidDate(order.actualDelivery)?.toISOString() ?? null,
      transitHours,
      slaStatus,
      podVerified,
      status: order.status,
      ...(options.includeFinancials
        ? {
            totalAmount: order.totalAmount ?? null,
            currency: order.currency || detectedCurrency,
            paymentStatus: order.paymentStatus || 'UNPAID',
          }
        : {}),
    };
    shipments.push(shipmentRow);
  }

  const activeTotal = orders.length - cancelledOrders;
  const completionRatePercent =
    activeTotal > 0 ? roundToOneDecimal((deliveredOrders / activeTotal) * 100) : 0;
  const onTimeRatePercent =
    onTimeEvaluatedCount > 0
      ? roundToOneDecimal((onTimeDeliveredCount / onTimeEvaluatedCount) * 100)
      : null;
  const podCompliancePercent =
    deliveredOrders > 0 ? roundToOneDecimal((podCompliantCount / deliveredOrders) * 100) : 0;
  const averageTransitHours =
    transitCount > 0 ? roundToOneDecimal(totalTransitHours / transitCount) : null;

  const laneBreakdown: KpiLaneBreakdownRow[] = Array.from(laneAccumulators.entries())
    .map(([laneLabel, metrics]) => ({
      laneLabel,
      orderCount: metrics.orderCount,
      deliveredCount: metrics.deliveredCount,
      onTimeCount: metrics.onTimeCount,
      onTimeRatePercent:
        metrics.slaEvaluatedCount > 0
          ? roundToOneDecimal((metrics.onTimeCount / metrics.slaEvaluatedCount) * 100)
          : null,
      averageTransitHours:
        metrics.transitCount > 0
          ? roundToOneDecimal(metrics.transitSum / metrics.transitCount)
          : null,
      totalWeightKg: roundToOneDecimal(metrics.totalWeightKg),
    }))
    .sort((left, right) => right.orderCount - left.orderCount);

  const cargoBreakdown: KpiCargoBreakdownRow[] = Array.from(cargoAccumulators.entries())
    .map(([cargoType, metrics]) => ({
      cargoType,
      orderCount: metrics.orderCount,
      sharePercent:
        orders.length > 0 ? roundToOneDecimal((metrics.orderCount / orders.length) * 100) : 0,
      totalWeightKg: roundToOneDecimal(metrics.totalWeightKg),
      totalPallets: metrics.totalPallets,
    }))
    .sort((left, right) => right.orderCount - left.orderCount);

  const trendBuckets: KpiTrendBucket[] = Array.from(trendAccumulators.entries())
    .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
    .map(([bucketKey, metrics]) => ({
      bucketKey,
      label: metrics.label,
      totalCount: metrics.totalCount,
      deliveredCount: metrics.deliveredCount,
      onTimeCount: metrics.onTimeCount,
    }));

  const financials: KpiFinancialSummary | null = options.includeFinancials
    ? {
        currency: detectedCurrency,
        totalBilledAmount: roundToTwoDecimals(totalBilledAmount),
        paidAmount: roundToTwoDecimals(paidAmount),
        unpaidAmount: roundToTwoDecimals(unpaidAmount),
        collectionRatePercent:
          totalBilledAmount > 0
            ? roundToOneDecimal((paidAmount / totalBilledAmount) * 100)
            : 0,
      }
    : null;

  return {
    scope: options.customer ? 'CUSTOMER' : 'ALL_CLIENTS',
    customer: options.customer,
    period: options.period,
    includeFinancials: options.includeFinancials,
    generatedAt: now.toISOString(),
    summary: {
      totalOrders: orders.length,
      deliveredOrders,
      inTransitOrders,
      pendingOrders,
      cancelledOrders,
      completionRatePercent,
      onTimeEvaluatedCount,
      onTimeDeliveredCount,
      onTimeRatePercent,
      podCompliantCount,
      podCompliancePercent,
      averageTransitHours,
      totalWeightKg: roundToOneDecimal(totalWeightKg),
      totalVolumeCbm: roundToOneDecimal(totalVolumeCbm),
      totalPallets,
    },
    financials,
    laneBreakdown,
    cargoBreakdown,
    trendBuckets,
    shipments,
  };
}

export function buildClientKpiSummaryText(
  report: ClientKpiReportData,
  companyName = 'MMT Logistics',
  executiveNote?: string | null
): string {
  const clientLabel = report.customer
    ? `${report.customer.companyName} (${report.customer.accountNumber})`
    : 'All Clients Executive Summary';
  const onTimeDisplay =
    report.summary.onTimeRatePercent !== null ? `${report.summary.onTimeRatePercent}%` : 'N/A';
  const avgTransitDisplay =
    report.summary.averageTransitHours !== null ? `${report.summary.averageTransitHours} hrs` : 'N/A';

  const lines: string[] = [
    `${companyName} — Client KPI & SLA Report`,
    `Client: ${clientLabel}`,
    `Period: ${report.period.label} (${report.period.from} to ${report.period.to})`,
    '',
    `Total Shipments: ${report.summary.totalOrders}`,
    `Delivered: ${report.summary.deliveredOrders} (${report.summary.completionRatePercent}% completion)`,
    `On-Time Delivery SLA: ${onTimeDisplay} (${report.summary.onTimeDeliveredCount}/${report.summary.onTimeEvaluatedCount} evaluated)`,
    `POD Compliance: ${report.summary.podCompliancePercent}% (${report.summary.podCompliantCount}/${report.summary.deliveredOrders} delivered)`,
    `Average Transit Time: ${avgTransitDisplay}`,
    `Cargo Volume: ${report.summary.totalWeightKg.toLocaleString('en-US')} kg · ${report.summary.totalPallets} pallets`,
  ];

  if (report.financials) {
    lines.push(
      `Total Billed: ${report.financials.totalBilledAmount.toLocaleString('en-US')} ${report.financials.currency} (Collected: ${report.financials.paidAmount.toLocaleString('en-US')} ${report.financials.currency}, Outstanding: ${report.financials.unpaidAmount.toLocaleString('en-US')} ${report.financials.currency})`
    );
  }

  if (executiveNote?.trim()) {
    lines.push('', `Notes: ${executiveNote.trim()}`);
  }

  return lines.join('\n');
}

function escapeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  const formulaSafeText = /^[=+\-@]/.test(text) ? `'${text}` : text;
  if (/[",\n\r]/.test(formulaSafeText)) {
    return `"${formulaSafeText.replace(/"/g, '""')}"`;
  }
  return formulaSafeText;
}

export function buildKpiCsvContent(report: ClientKpiReportData): string {
  const headers = [
    'Tracking Number',
    'Waybill Number',
    'Client',
    'Order Date',
    'Route',
    'Cargo Type',
    'Weight (KG)',
    'Pallets',
    'Scheduled Delivery',
    'Actual Delivery',
    'Transit Hours',
    'SLA Status',
    'POD Verified',
    'Order Status',
  ];

  if (report.includeFinancials) {
    headers.push('Amount', 'Currency', 'Payment Status');
  }

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const shipment of report.shipments) {
    const cells: unknown[] = [
      shipment.trackingNumber,
      shipment.waybillNumber || '',
      shipment.customerName,
      shipment.orderDate.slice(0, 10),
      shipment.route,
      shipment.cargoType,
      shipment.weightKg ?? '',
      shipment.pallets ?? '',
      shipment.scheduledDelivery ? shipment.scheduledDelivery.slice(0, 10) : '',
      shipment.actualDelivery ? shipment.actualDelivery.slice(0, 10) : '',
      shipment.transitHours ?? '',
      shipment.slaStatus,
      shipment.podVerified ? 'YES' : 'NO',
      shipment.status,
    ];

    if (report.includeFinancials) {
      cells.push(shipment.totalAmount ?? '', shipment.currency || 'SAR', shipment.paymentStatus || '');
    }

    rows.push(cells.map(escapeCsvCell).join(','));
  }

  return rows.join('\n');
}

export function buildKpiMailtoHref(
  email: string | null | undefined,
  subject: string,
  body: string
): string | null {
  const trimmedEmail = email?.trim() || '';
  if (!trimmedEmail) {
    return null;
  }
  return `mailto:${encodeURIComponent(trimmedEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildKpiWhatsAppHref(
  phoneOrWhatsapp: string | null | undefined,
  text: string
): string | null {
  if (!phoneOrWhatsapp) {
    return null;
  }
  let digits = phoneOrWhatsapp.replace(/[^\d]/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `966${digits.slice(1)}`;
  }
  if (digits.length < 7) {
    return null;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
