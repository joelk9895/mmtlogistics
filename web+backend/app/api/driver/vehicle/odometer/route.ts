import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_VEHICLES,
  invalidateApiCacheTags,
} from '@/lib/api-cache';

export async function PATCH(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'DRIVER' && session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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
      return NextResponse.json({ error: 'Driver profile not found' }, { status: 404 });
    }

    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      include: { primaryVehicle: true },
    });

    if (!driver || !driver.primaryVehicle) {
      return NextResponse.json({ error: 'No vehicle assigned to this driver' }, { status: 400 });
    }

    const body = await request.json();
    const { odometerKm } = body;

    const odo = parseFloat(odometerKm);
    if (isNaN(odo) || odo < 0) {
      return NextResponse.json({ error: 'Valid odometer reading in km is required' }, { status: 400 });
    }

    const updatedVehicle = await prisma.vehicle.update({
      where: { id: driver.primaryVehicle.id },
      data: {
        currentOdometerKm: odo,
        lastOdometerUpdate: new Date(),
      },
    });

    invalidateApiCacheTags([buildDriverCacheTag(driverId), CACHE_TAG_DRIVER_ALL, CACHE_TAG_VEHICLES]);

    return NextResponse.json({
      success: true,
      currentOdometerKm: updatedVehicle.currentOdometerKm,
      lastOdometerUpdate: updatedVehicle.lastOdometerUpdate,
      message: 'Odometer updated successfully.',
    });
  } catch (error) {
    console.error('Failed to update odometer:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
