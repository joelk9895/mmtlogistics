import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_MAINTENANCE,
  CACHE_TAG_REQUESTS,
  CACHE_TAG_STATS,
  CACHE_TAG_VEHICLES,
  invalidateApiCacheTags,
} from '@/lib/api-cache';

type MaintenanceType = 'PREVENTIVE' | 'CORRECTIVE' | 'EMERGENCY' | 'SCHEDULED' | 'OVERHAUL';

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
    const { title, description, type, category, severity, odometerAtService, photoUrl } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ error: 'Issue title is required' }, { status: 400 });
    }

    const validTypes: MaintenanceType[] = ['PREVENTIVE', 'CORRECTIVE', 'EMERGENCY', 'SCHEDULED', 'OVERHAUL'];
    const recordType: MaintenanceType = validTypes.includes(type) ? type : 'CORRECTIVE';

    const notesSummary = [
      category ? `Category: ${category}` : null,
      severity ? `Severity: ${severity}` : null,
      photoUrl ? `Photo: ${photoUrl}` : null,
      `Reported by Driver: ${driver.firstName} ${driver.lastName} (${driver.employeeId})`,
    ].filter(Boolean).join(' | ');

    const odo = odometerAtService ? parseFloat(odometerAtService) : null;

    const record = await prisma.maintenanceRecord.create({
      data: {
        vehicleId: driver.primaryVehicle.id,
        title: title.trim(),
        description: description ? description.trim() : null,
        type: recordType,
        status: 'SCHEDULED',
        scheduledDate: new Date(),
        odometerAtService: odo,
        notes: notesSummary,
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

    if (severity === 'CRITICAL' || recordType === 'EMERGENCY') {
      await prisma.vehicle.update({
        where: { id: driver.primaryVehicle.id },
        data: { status: 'IN_MAINTENANCE' },
      });
    }

    invalidateApiCacheTags([
      buildDriverCacheTag(driverId),
      CACHE_TAG_DRIVER_ALL,
      CACHE_TAG_VEHICLES,
      CACHE_TAG_MAINTENANCE,
      CACHE_TAG_REQUESTS,
      CACHE_TAG_STATS,
    ]);

    return NextResponse.json({
      success: true,
      record,
      message: 'Maintenance request submitted to dispatch workshop.',
    }, { status: 201 });
  } catch (error) {
    console.error('Failed to create driver maintenance request:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
