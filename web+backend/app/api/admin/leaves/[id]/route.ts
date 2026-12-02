import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { isCurrentlyOnLeave } from '@/lib/driver-availability';
import {
  CACHE_TAG_DRIVERS,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_REQUESTS,
  CACHE_TAG_STATS,
  invalidateApiCacheTags,
} from '@/lib/api-cache';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { status } = body;

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const leave = await prisma.driverLeave.update({
      where: { id },
      data: { status },
      include: {
        driver: {
          include: {
            leaves: true,
          },
        },
      },
    });

    if (leave.driver) {
      const onLeaveNow = isCurrentlyOnLeave(
        leave.driver.leaves
          .filter((l) => (l.id === leave.id ? status === 'APPROVED' : l.status === 'APPROVED'))
          .map((l) => ({ startDate: l.startDate, endDate: l.endDate }))
      );

      if (leave.driver.status === 'ACTIVE' || leave.driver.status === 'ON_LEAVE') {
        await prisma.driver.update({
          where: { id: leave.driverId },
          data: {
            status: onLeaveNow ? 'ON_LEAVE' : 'ACTIVE',
          },
        });
      }
    }

    invalidateApiCacheTags([
      CACHE_TAG_DRIVERS,
      CACHE_TAG_REQUESTS,
      CACHE_TAG_STATS,
      CACHE_TAG_DRIVER_ALL,
    ]);

    return NextResponse.json({ leave });
  } catch (error) {
    console.error('Failed to update leave request:', error);
    return NextResponse.json({ error: 'Failed to update leave' }, { status: 500 });
  }
}
