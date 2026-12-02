import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_EXPENSES,
  CACHE_TAG_REQUESTS,
  CACHE_TAG_STATS,
  CACHE_TAG_VEHICLES,
  invalidateApiCacheTags,
} from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';
import { OPERATIONAL_ROLES, isRoleAuthorized } from '@/lib/auth-policy';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isRoleAuthorized(session.role, OPERATIONAL_ROLES)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let driverId = session.driverId;
    if (!driverId) {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { driverId: true },
      });
      driverId = user?.driverId || undefined;
    }

    if (!driverId) {
      return NextResponse.json({ error: 'No associated driver account' }, { status: 400 });
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVER_ALL, buildDriverCacheTag(driverId), CACHE_TAG_EXPENSES],
        ttlSeconds: 15,
        staleWhileRevalidateSeconds: 30,
        scopeKey: session.userId,
      },
      async () => {
        const expenses = await prisma.driverExpense.findMany({
          where: { driverId },
          orderBy: { date: 'desc' },
          include: {
            order: {
              select: {
                id: true,
                trackingNumber: true,
              },
            },
          },
        });

        return { expenses };
      }
    );
  } catch (error) {
    console.error('Failed to fetch expenses:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isRoleAuthorized(session.role, OPERATIONAL_ROLES)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let driverId = session.driverId;
    if (!driverId) {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { driverId: true },
      });
      driverId = user?.driverId || undefined;
    }

    if (!driverId) {
      return NextResponse.json({ error: 'No associated driver account' }, { status: 400 });
    }

    const body = await request.json();
    const { category, amount, description, receiptUrl, date, orderId, liters, odometerKm, station } = body;

    if (!amount || isNaN(Number(amount))) {
      return NextResponse.json({ error: 'Valid amount in SAR is required' }, { status: 400 });
    }

    const newExpense = await prisma.driverExpense.create({
      data: {
        driverId,
        category: category || 'OTHER',
        amount: parseFloat(amount),
        description: description || null,
        receiptUrl: receiptUrl || null,
        date: date ? new Date(date) : new Date(),
        orderId: orderId || null,
        status: 'PENDING',
      },
    });

    // If it's a fuel expense and driver has a primary vehicle, also log in FuelLog for fleet tracking
    if (category === 'FUEL') {
      try {
        const driver = await prisma.driver.findUnique({
          where: { id: driverId },
          select: { firstName: true, lastName: true, primaryVehicle: { select: { id: true } } },
        });

        if (driver?.primaryVehicle) {
          await prisma.fuelLog.create({
            data: {
              vehicleId: driver.primaryVehicle.id,
              date: date ? new Date(date) : new Date(),
              liters: liters ? parseFloat(liters) : (parseFloat(amount) / 2.33), // Approx SAR/L in KSA if omitted
              totalCostSar: parseFloat(amount),
              odometerKm: odometerKm ? parseFloat(odometerKm) : null,
              station: station || 'Petrol Station',
              driverName: `${driver.firstName} ${driver.lastName}`,
              notes: description || 'Logged from Driver Mobile App',
            },
          });
        }
      } catch (fuelErr) {
        console.warn('Could not auto-create FuelLog:', fuelErr);
      }
    }

    invalidateApiCacheTags([
      buildDriverCacheTag(driverId),
      CACHE_TAG_DRIVER_ALL,
      CACHE_TAG_EXPENSES,
      CACHE_TAG_REQUESTS,
      CACHE_TAG_STATS,
      CACHE_TAG_VEHICLES,
    ]);

    return NextResponse.json({ success: true, expense: newExpense });
  } catch (error) {
    console.error('Failed to create expense:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
