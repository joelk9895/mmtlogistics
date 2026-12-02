import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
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
import { respondWithCachedPayload } from '@/lib/api-response';

type MaintenanceType = 'PREVENTIVE' | 'CORRECTIVE' | 'EMERGENCY' | 'SCHEDULED' | 'OVERHAUL';
type MaintenanceStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'OVERDUE';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const type = searchParams.get('type');
    const vehicleId = searchParams.get('vehicleId');
    const search = searchParams.get('search');
    const includeVehicles = searchParams.get('includeVehicles') !== 'false';
    const limit = parseInt(searchParams.get('limit') || '100', 10);

    const where: Prisma.MaintenanceRecordWhereInput = {};

    if (status && ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'OVERDUE'].includes(status)) {
      where.status = status as MaintenanceStatus;
    }

    if (type && ['PREVENTIVE', 'CORRECTIVE', 'EMERGENCY', 'SCHEDULED', 'OVERHAUL'].includes(type)) {
      where.type = type as MaintenanceType;
    }

    if (vehicleId) {
      where.vehicleId = vehicleId;
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { vendor: { contains: q, mode: 'insensitive' } },
        { invoiceNumber: { contains: q, mode: 'insensitive' } },
        { vehicle: { fleetNumber: { contains: q, mode: 'insensitive' } } },
        { vehicle: { licensePlate: { contains: q, mode: 'insensitive' } } },
        { vehicle: { make: { contains: q, mode: 'insensitive' } } },
        { vehicle: { model: { contains: q, mode: 'insensitive' } } },
      ];
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_MAINTENANCE, CACHE_TAG_VEHICLES],
        ttlSeconds: 20,
        staleWhileRevalidateSeconds: 40,
      },
      async () => {
    const [
      records,
      costAggregate,
      statusCounts,
      typeCounts,
      vehiclesInMaintenanceCount,
      allVehicles,
      emergencyCount,
    ] = await Promise.all([
      prisma.maintenanceRecord.findMany({
        where,
        orderBy: { scheduledDate: 'desc' },
        take: limit,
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
      }),
      prisma.maintenanceRecord.aggregate({
        _sum: {
          totalCostSar: true,
          laborCostSar: true,
          partsCostSar: true,
        },
      }),
      prisma.maintenanceRecord.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { totalCostSar: true },
      }),
      prisma.maintenanceRecord.groupBy({
        by: ['type'],
        _count: { _all: true },
        _sum: { totalCostSar: true },
      }),
      prisma.vehicle.count({
        where: { status: 'IN_MAINTENANCE' },
      }),
      includeVehicles
        ? prisma.vehicle.findMany({
            select: {
              id: true,
              fleetNumber: true,
              make: true,
              model: true,
              licensePlate: true,
              currentOdometerKm: true,
              status: true,
            },
            orderBy: { fleetNumber: 'asc' },
          })
        : Promise.resolve([]),
      prisma.maintenanceRecord.count({
        where: { type: 'EMERGENCY' },
      }),
    ]);

    const statusMap: Record<string, { count: number; cost: number }> = {};
    statusCounts.forEach((s) => {
      statusMap[s.status] = {
        count: s._count._all,
        cost: s._sum.totalCostSar || 0,
      };
    });

    const costByType = typeCounts.map((t) => ({
      type: t.type,
      count: t._count._all,
      cost: t._sum.totalCostSar || 0,
    }));

    return {
      records,
      vehicles: allVehicles,
      summary: {
        totalCostSar: costAggregate._sum.totalCostSar || 0,
        laborCostSar: costAggregate._sum.laborCostSar || 0,
        partsCostSar: costAggregate._sum.partsCostSar || 0,
        totalRecords: records.length,
        scheduledCount: statusMap['SCHEDULED']?.count || 0,
        inProgressCount: statusMap['IN_PROGRESS']?.count || 0,
        completedCount: statusMap['COMPLETED']?.count || 0,
        overdueCount: statusMap['OVERDUE']?.count || 0,
        emergencyCount,
        vehiclesInMaintenanceCount,
      },
      costByType,
    };
      }
    );
  } catch (error) {
    console.error('Failed to fetch admin maintenance records:', error);
    return NextResponse.json({ error: 'Failed to fetch maintenance records' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      vehicleId,
      title,
      type,
      status,
      scheduledDate,
      startDate,
      completedDate,
      odometerAtService,
      laborCostSar,
      partsCostSar,
      totalCostSar,
      vendor,
      invoiceNumber,
      warrantyUntil,
      partsReplaced,
      nextServiceDate,
      nextServiceKm,
      notes,
    } = body;

    if (!vehicleId) {
      return NextResponse.json({ error: 'Vehicle selection is required' }, { status: 400 });
    }

    if (!title || !title.trim()) {
      return NextResponse.json({ error: 'Work order title is required' }, { status: 400 });
    }

    const labor = laborCostSar ? parseFloat(laborCostSar) : 0;
    const parts = partsCostSar ? parseFloat(partsCostSar) : 0;
    const total = totalCostSar ? parseFloat(totalCostSar) : (labor + parts > 0 ? labor + parts : null);
    const odo = odometerAtService ? parseFloat(odometerAtService) : null;

    const record = await prisma.maintenanceRecord.create({
      data: {
        vehicleId,
        title: title.trim(),
        type: type || 'PREVENTIVE',
        status: status || 'SCHEDULED',
        scheduledDate: scheduledDate ? new Date(scheduledDate) : new Date(),
        startDate: startDate ? new Date(startDate) : (status === 'IN_PROGRESS' ? new Date() : null),
        completedDate: completedDate ? new Date(completedDate) : (status === 'COMPLETED' ? new Date() : null),
        odometerAtService: odo,
        laborCostSar: labor > 0 ? labor : null,
        partsCostSar: parts > 0 ? parts : null,
        totalCostSar: total,
        vendor: vendor ? vendor.trim() : null,
        invoiceNumber: invoiceNumber ? invoiceNumber.trim() : null,
        warrantyUntil: warrantyUntil ? new Date(warrantyUntil) : null,
        partsReplaced: partsReplaced ? partsReplaced.trim() : null,
        nextServiceDate: nextServiceDate ? new Date(nextServiceDate) : null,
        nextServiceKm: nextServiceKm ? parseFloat(nextServiceKm) : null,
        notes: notes ? notes.trim() : null,
      },
      include: {
        vehicle: true,
      },
    });

    // Update vehicle status & service schedule
    const vehicleUpdates: Prisma.VehicleUpdateInput = {};
    if (status === 'IN_PROGRESS' || type === 'EMERGENCY') {
      vehicleUpdates.status = 'IN_MAINTENANCE';
    }
    if (odo && (!record.vehicle.currentOdometerKm || odo > record.vehicle.currentOdometerKm)) {
      vehicleUpdates.currentOdometerKm = odo;
      vehicleUpdates.lastOdometerUpdate = new Date();
    }
    if (nextServiceDate) {
      vehicleUpdates.nextServiceDueDate = new Date(nextServiceDate);
    }
    if (nextServiceKm) {
      vehicleUpdates.nextServiceDueKm = parseFloat(nextServiceKm);
    }

    if (Object.keys(vehicleUpdates).length > 0) {
      await prisma.vehicle.update({
        where: { id: vehicleId },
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

    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    console.error('Failed to create maintenance work order:', error);
    return NextResponse.json({ error: 'Failed to create work order' }, { status: 500 });
  }
}
