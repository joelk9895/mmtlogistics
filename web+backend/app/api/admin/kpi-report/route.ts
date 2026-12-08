import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import { ADMIN_DISPATCHER_ROLES } from '@/lib/auth-policy';
import { CACHE_TAG_CUSTOMERS, CACHE_TAG_ORDERS, CACHE_TAG_STATS } from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';
import { getPlatformSettings } from '@/lib/platform-settings';
import {
  aggregateClientKpiReport,
  resolveKpiDateRange,
  type KpiCustomerSummary,
} from '@/lib/kpi-report';

export async function GET(request: Request) {
  const authError = await authenticate(request, ADMIN_DISPATCHER_ROLES);
  if (authError) {
    return authError;
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawCustomerId = searchParams.get('customerId')?.trim() || '';
    const customerId =
      rawCustomerId && rawCustomerId.toUpperCase() !== 'ALL' ? rawCustomerId : null;
    const preset = searchParams.get('preset');
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const includeFinancials = searchParams.get('includeFinancials') === 'true';

    const resolvedPeriod = resolveKpiDateRange({ preset, from, to });
    if (!resolvedPeriod.ok) {
      return NextResponse.json({ error: resolvedPeriod.error }, { status: 400 });
    }

    const { period } = resolvedPeriod;

    if (customerId) {
      const targetCustomer = await prisma.customer.findUnique({
        where: { id: customerId },
        select: { id: true },
      });
      if (!targetCustomer) {
        return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
      }
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_ORDERS, CACHE_TAG_CUSTOMERS, CACHE_TAG_STATS],
        ttlSeconds: 15,
        staleWhileRevalidateSeconds: 30,
      },
      async () => {
        const [customers, orders, settings] = await Promise.all([
          prisma.customer.findMany({
            orderBy: { companyName: 'asc' },
            select: {
              id: true,
              accountNumber: true,
              companyName: true,
              companyNameAr: true,
              contactPerson: true,
              email: true,
              phone: true,
              whatsapp: true,
              crNumber: true,
            },
          }),
          prisma.order.findMany({
            where: {
              ...(customerId ? { customerId } : {}),
              orderDate: {
                gte: new Date(period.fromIso),
                lte: new Date(period.toIso),
              },
            },
            orderBy: { orderDate: 'desc' },
            select: {
              id: true,
              trackingNumber: true,
              waybillNumber: true,
              status: true,
              orderDate: true,
              scheduledPickup: true,
              scheduledDelivery: true,
              actualPickup: true,
              actualDelivery: true,
              deliveryDurationHours: true,
              pickupCity: true,
              dropoffCity: true,
              pickupLocation: true,
              dropoffLocation: true,
              cargoType: true,
              weightKg: true,
              volumeCbm: true,
              pallets: true,
              receiver: true,
              podStatus: true,
              attachmentReferences: true,
              totalAmount: true,
              currency: true,
              paymentStatus: true,
              customer: {
                select: {
                  id: true,
                  companyName: true,
                  accountNumber: true,
                },
              },
              locations: {
                orderBy: { sequence: 'asc' },
                select: {
                  type: true,
                  city: true,
                  address: true,
                },
              },
            },
          }),
          getPlatformSettings(),
        ]);

        const selectedCustomer: KpiCustomerSummary | null = customerId
          ? customers.find((item) => item.id === customerId) ?? null
          : null;

        const report = aggregateClientKpiReport(orders, {
          customer: selectedCustomer,
          period,
          includeFinancials,
        });

        return {
          report,
          customers,
          companyName: settings.companyName,
          period,
        };
      }
    );
  } catch (error) {
    console.error('Failed to build client KPI report:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
