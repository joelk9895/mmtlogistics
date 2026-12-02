import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_VEHICLES,
  invalidateApiCacheTags,
} from '@/lib/api-cache';

export async function POST(request: Request) {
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
    const { inspectionType, checklist, overallResult, failReasons, odometerKm, notes } = body;

    const odo = odometerKm ? parseFloat(odometerKm) : null;
    const result = overallResult || (failReasons ? 'FAIL' : 'PASS');

    const inspection = await prisma.vehicleInspection.create({
      data: {
        vehicleId: driver.primaryVehicle.id,
        inspectionType: inspectionType === 'POST_TRIP' ? 'POST_TRIP' : 'PRE_TRIP',
        inspectedBy: `${driver.firstName} ${driver.lastName} (${driver.employeeId})`,
        date: new Date(),
        checklistJson: checklist ? JSON.stringify(checklist) : null,
        overallResult: result,
        failReasons: failReasons || null,
        odometerKm: odo,
        notes: notes || null,
      },
    });

    if (odo && (!driver.primaryVehicle.currentOdometerKm || odo > driver.primaryVehicle.currentOdometerKm)) {
      await prisma.vehicle.update({
        where: { id: driver.primaryVehicle.id },
        data: {
          currentOdometerKm: odo,
          lastOdometerUpdate: new Date(),
        },
      });
    }

    invalidateApiCacheTags([buildDriverCacheTag(driverId), CACHE_TAG_DRIVER_ALL, CACHE_TAG_VEHICLES]);

    return NextResponse.json({
      success: true,
      inspection,
      message: `Inspection recorded successfully (${result}).`,
    }, { status: 201 });
  } catch (error) {
    console.error('Failed to record vehicle inspection:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
