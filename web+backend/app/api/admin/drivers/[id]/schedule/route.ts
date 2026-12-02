import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { leaveBalance } from '@/lib/leave-balance';
import { getPlatformSettings } from '@/lib/platform-settings';
import { CACHE_TAG_DRIVERS, CACHE_TAG_ORDERS } from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session || session.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVERS, CACHE_TAG_ORDERS],
        ttlSeconds: 30,
        staleWhileRevalidateSeconds: 60,
      },
      async () => {
        const driver = await prisma.driver.findUnique({
          where: { id },
          select: { annualLeaveAllowance: true, usePlatformLeaveAllowance: true },
        });
        if (!driver) {
          return NextResponse.json({ error: 'Driver not found' }, { status: 404 });
        }

        const [orders, leaves, settings] = await Promise.all([
          prisma.order.findMany({
            where: { assignedDriverId: id },
            include: { customer: { select: { companyName: true } } },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.driverLeave.findMany({
            where: { driverId: id },
            orderBy: { startDate: 'desc' },
          }),
          getPlatformSettings(),
        ]);

        return {
          orders,
          leaves,
          leaveBalance: leaveBalance(
            leaves,
            driver.usePlatformLeaveAllowance
              ? settings.defaultAnnualLeaveDays
              : (driver.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays)
          ),
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch admin driver schedule:', error);
    return NextResponse.json({ error: 'Failed to fetch schedule' }, { status: 500 });
  }
}
