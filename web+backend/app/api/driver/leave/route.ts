import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { leaveBalance, leaveDaysInYear } from '@/lib/leave-balance';
import { getPlatformSettings } from '@/lib/platform-settings';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVERS,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_REQUESTS,
  CACHE_TAG_STATS,
  invalidateApiCacheTags,
} from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'DRIVER' && session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let driverId = session.driverId;
    if (!driverId) {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        include: { driver: { include: { leaves: { orderBy: { createdAt: 'desc' } } } } },
      });
      if (!user || !user.driverId) {
        return NextResponse.json({ error: 'Driver profile not found' }, { status: 404 });
      }
      driverId = user.driverId;
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVER_ALL, buildDriverCacheTag(driverId), CACHE_TAG_DRIVERS],
        ttlSeconds: 15,
        staleWhileRevalidateSeconds: 30,
        scopeKey: session.userId,
      },
      async () => {
        const driver = await prisma.driver.findUnique({
          where: { id: driverId },
          include: {
            leaves: {
              orderBy: { startDate: 'desc' },
            },
          },
        });

        if (!driver) {
          return NextResponse.json({ error: 'Driver not found' }, { status: 404 });
        }

        const settings = await getPlatformSettings();
        const currentYear = new Date().getUTCFullYear();
        const allowance = driver.usePlatformLeaveAllowance
          ? settings.defaultAnnualLeaveDays
          : (driver.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays);
        const balance = leaveBalance(driver.leaves, allowance, currentYear);

        return {
          leaves: driver.leaves,
          leaveBalance: balance,
          allowance,
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch leave data:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || session.role !== 'DRIVER') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let driverId = session.driverId;
    let driverWithLeaves;

    if (driverId) {
      driverWithLeaves = await prisma.driver.findUnique({
        where: { id: driverId },
        include: { leaves: true },
      });
    } else {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        include: { driver: { include: { leaves: true } } },
      });
      driverWithLeaves = user?.driver;
      driverId = user?.driverId || undefined;
    }

    if (!driverWithLeaves || !driverId) {
      return NextResponse.json({ error: 'Driver profile not found' }, { status: 404 });
    }

    const body = await request.json();
    const { startDate, endDate, reason } = body;

    if (!startDate || !endDate || !reason) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return NextResponse.json({ error: 'End date must be on or after the start date' }, { status: 400 });
    }
    if (start.getUTCFullYear() !== end.getUTCFullYear()) {
      return NextResponse.json({ error: 'Leave requests must fall within one calendar year' }, { status: 400 });
    }

    const requestedLeave = { startDate: start, endDate: end };
    const requestedDays = leaveDaysInYear(requestedLeave, start.getUTCFullYear());
    const overlappingLeave = driverWithLeaves.leaves.some((leave) =>
      leave.status !== 'REJECTED' && start <= leave.endDate && end >= leave.startDate
    );
    if (overlappingLeave) {
      return NextResponse.json({ error: 'You already have a leave request for part of these dates' }, { status: 400 });
    }

    const settings = await getPlatformSettings();
    const allowance = driverWithLeaves.usePlatformLeaveAllowance
      ? settings.defaultAnnualLeaveDays
      : (driverWithLeaves.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays);
    const balance = leaveBalance(driverWithLeaves.leaves, allowance, start.getUTCFullYear());
    if (requestedDays > balance.remaining) {
      return NextResponse.json({
        error: `This request needs ${requestedDays} day(s), but only ${balance.remaining} day(s) remain in your ${balance.year} leave balance.`,
      }, { status: 400 });
    }

    const leave = await prisma.driverLeave.create({
      data: {
        driverId,
        startDate: start,
        endDate: end,
        reason,
        status: 'PENDING',
      },
    });

    invalidateApiCacheTags([
      buildDriverCacheTag(driverId),
      CACHE_TAG_DRIVER_ALL,
      CACHE_TAG_DRIVERS,
      CACHE_TAG_REQUESTS,
      CACHE_TAG_STATS,
    ]);

    return NextResponse.json({
      leave,
      leaveBalance: leaveBalance([...driverWithLeaves.leaves, leave], allowance, start.getUTCFullYear()),
    });
  } catch (error) {
    console.error('Failed to request leave:', error);
    return NextResponse.json({ error: 'Failed to request leave' }, { status: 500 });
  }
}
