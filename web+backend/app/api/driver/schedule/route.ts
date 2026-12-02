import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { leaveBalance } from '@/lib/leave-balance';
import { getPlatformSettings } from '@/lib/platform-settings';
import { CACHE_TAG_DRIVERS, CACHE_TAG_DRIVER_ALL } from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || session.role !== 'DRIVER') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVER_ALL, CACHE_TAG_DRIVERS],
        ttlSeconds: 15,
        staleWhileRevalidateSeconds: 30,
        scopeKey: session.userId,
      },
      async () => {
        const user = await prisma.user.findUnique({
          where: { id: session.userId },
          include: { driver: true },
        });

        if (!user || !user.driverId) {
          return NextResponse.json({ error: 'Driver profile not found' }, { status: 404 });
        }

        const [orders, leaves, settings] = await Promise.all([
          prisma.order.findMany({
            where: { assignedDriverId: user.driverId },
            include: {
              customer: { select: { companyName: true } },
              locations: { orderBy: { sequence: 'asc' }, select: { type: true, scheduledDate: true, city: true, address: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.driverLeave.findMany({
            where: { driverId: user.driverId },
            orderBy: { startDate: 'desc' },
          }),
          getPlatformSettings(),
        ]);
        return {
          orders,
          leaves,
          leaveBalance: leaveBalance(leaves, user.driver!.usePlatformLeaveAllowance ? settings.defaultAnnualLeaveDays : (user.driver!.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays)),
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch schedule:', error);
    return NextResponse.json({ error: 'Failed to fetch schedule' }, { status: 500 });
  }
}
