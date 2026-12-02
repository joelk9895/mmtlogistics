import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_MAINTENANCE,
  CACHE_TAG_REQUESTS,
  CACHE_TAG_STATS,
  CACHE_TAG_VEHICLES,
  invalidateApiCacheTags,
} from '@/lib/api-cache';

type MaintenanceType = 'PREVENTIVE' | 'CORRECTIVE' | 'EMERGENCY' | 'SCHEDULED' | 'OVERHAUL';
type MaintenanceStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'OVERDUE';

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

    const existingRecord = await prisma.maintenanceRecord.findUnique({
      where: { id },
      include: { vehicle: true },
    });

    if (!existingRecord) {
      return NextResponse.json({ error: 'Maintenance record not found' }, { status: 404 });
    }

    const {
      title,
      type,
      status,
      vendor,
      notes,
      scheduledDate,
      startDate,
      completedDate,
      odometerAtService,
      laborCostSar,
      partsCostSar,
      totalCostSar,
      invoiceNumber,
      warrantyUntil,
      partsReplaced,
      nextServiceDate,
      nextServiceKm,
      vehicleId,
    } = body;

    const data: Record<string, unknown> = {};

    if (title !== undefined) data.title = title.trim();
    if (type !== undefined) data.type = type as MaintenanceType;
    if (status !== undefined) data.status = status as MaintenanceStatus;
    if (vendor !== undefined) data.vendor = vendor ? vendor.trim() : null;
    if (notes !== undefined) data.notes = notes ? notes.trim() : null;
    if (invoiceNumber !== undefined) data.invoiceNumber = invoiceNumber ? invoiceNumber.trim() : null;
    if (partsReplaced !== undefined) data.partsReplaced = partsReplaced ? partsReplaced.trim() : null;

    if (scheduledDate !== undefined) {
      data.scheduledDate = scheduledDate ? new Date(scheduledDate) : null;
    }
    if (startDate !== undefined) {
      data.startDate = startDate ? new Date(startDate) : null;
    } else if (status === 'IN_PROGRESS' && !existingRecord.startDate) {
      data.startDate = new Date();
    }

    if (completedDate !== undefined) {
      data.completedDate = completedDate ? new Date(completedDate) : null;
    } else if (status === 'COMPLETED' && !existingRecord.completedDate) {
      data.completedDate = new Date();
    }

    if (warrantyUntil !== undefined) {
      data.warrantyUntil = warrantyUntil ? new Date(warrantyUntil) : null;
    }
    if (nextServiceDate !== undefined) {
      data.nextServiceDate = nextServiceDate ? new Date(nextServiceDate) : null;
    }

    if (odometerAtService !== undefined) {
      data.odometerAtService = odometerAtService ? parseFloat(odometerAtService) : null;
    }
    if (nextServiceKm !== undefined) {
      data.nextServiceKm = nextServiceKm ? parseFloat(nextServiceKm) : null;
    }

    const labor = laborCostSar !== undefined ? (laborCostSar ? parseFloat(laborCostSar) : null) : undefined;
    const parts = partsCostSar !== undefined ? (partsCostSar ? parseFloat(partsCostSar) : null) : undefined;

    if (labor !== undefined) data.laborCostSar = labor;
    if (parts !== undefined) data.partsCostSar = parts;

    if (totalCostSar !== undefined) {
      data.totalCostSar = totalCostSar ? parseFloat(totalCostSar) : null;
    } else if (labor !== undefined || parts !== undefined) {
      const finalLabor = labor !== undefined ? (labor || 0) : (existingRecord.laborCostSar || 0);
      const finalParts = parts !== undefined ? (parts || 0) : (existingRecord.partsCostSar || 0);
      if (finalLabor + finalParts > 0) {
        data.totalCostSar = finalLabor + finalParts;
      }
    }

    if (vehicleId && vehicleId !== existingRecord.vehicleId) {
      data.vehicleId = vehicleId;
    }

    const record = await prisma.maintenanceRecord.update({
      where: { id },
      data,
      include: {
        vehicle: {
          select: {
            id: true,
            fleetNumber: true,
            make: true,
            model: true,
            licensePlate: true,
            status: true,
            currentOdometerKm: true,
            assignedDriver: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                employeeId: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    const targetVehicleId = (vehicleId as string) || existingRecord.vehicleId;

    // Synchronize vehicle status & odometer
    const vehicleUpdates: Record<string, unknown> = {};

    if (status === 'IN_PROGRESS' || type === 'EMERGENCY') {
      vehicleUpdates.status = 'IN_MAINTENANCE';
    } else if (status === 'COMPLETED' || status === 'CANCELLED') {
      const remainingActive = await prisma.maintenanceRecord.count({
        where: {
          vehicleId: targetVehicleId,
          id: { not: id },
          status: { in: ['SCHEDULED', 'IN_PROGRESS', 'OVERDUE'] },
        },
      });

      if (remainingActive === 0) {
        vehicleUpdates.status = 'ACTIVE';
      }
    }

    if (data.odometerAtService && typeof data.odometerAtService === 'number') {
      if (!existingRecord.vehicle.currentOdometerKm || data.odometerAtService > existingRecord.vehicle.currentOdometerKm) {
        vehicleUpdates.currentOdometerKm = data.odometerAtService;
        vehicleUpdates.lastOdometerUpdate = new Date();
      }
    }

    if (data.nextServiceDate) {
      vehicleUpdates.nextServiceDueDate = data.nextServiceDate;
    }
    if (data.nextServiceKm) {
      vehicleUpdates.nextServiceDueKm = data.nextServiceKm;
    }

    if (Object.keys(vehicleUpdates).length > 0) {
      await prisma.vehicle.update({
        where: { id: targetVehicleId },
        data: vehicleUpdates,
      });
    }

    invalidateApiCacheTags([
      CACHE_TAG_MAINTENANCE,
      CACHE_TAG_VEHICLES,
      CACHE_TAG_REQUESTS,
      CACHE_TAG_STATS,
      CACHE_TAG_DRIVER_ALL,
    ]);

    return NextResponse.json({ record });
  } catch (error) {
    console.error('Failed to update maintenance record:', error);
    return NextResponse.json({ error: 'Failed to update maintenance record' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const existingRecord = await prisma.maintenanceRecord.findUnique({
      where: { id },
      include: { vehicle: true },
    });

    if (!existingRecord) {
      return NextResponse.json({ error: 'Maintenance record not found' }, { status: 404 });
    }

    await prisma.maintenanceRecord.delete({
      where: { id },
    });

    // Check if vehicle can be restored to ACTIVE
    if (existingRecord.vehicle.status === 'IN_MAINTENANCE') {
      const remainingActive = await prisma.maintenanceRecord.count({
        where: {
          vehicleId: existingRecord.vehicleId,
          status: { in: ['SCHEDULED', 'IN_PROGRESS', 'OVERDUE'] },
        },
      });

      if (remainingActive === 0) {
        await prisma.vehicle.update({
          where: { id: existingRecord.vehicleId },
          data: { status: 'ACTIVE' },
        });
      }
    }

    invalidateApiCacheTags([
      CACHE_TAG_MAINTENANCE,
      CACHE_TAG_VEHICLES,
      CACHE_TAG_REQUESTS,
      CACHE_TAG_STATS,
      CACHE_TAG_DRIVER_ALL,
    ]);

    return NextResponse.json({ success: true, message: 'Maintenance record deleted' });
  } catch (error) {
    console.error('Failed to delete maintenance record:', error);
    return NextResponse.json({ error: 'Failed to delete maintenance record' }, { status: 500 });
  }
}
