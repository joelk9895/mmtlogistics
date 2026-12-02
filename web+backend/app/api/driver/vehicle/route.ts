import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { buildDriverCacheTag, CACHE_TAG_DRIVER_ALL, CACHE_TAG_VEHICLES } from '@/lib/api-cache';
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
        select: { driverId: true },
      });
      driverId = user?.driverId || undefined;
    }

    if (!driverId) {
      return NextResponse.json({ error: 'Driver profile not found' }, { status: 404 });
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVER_ALL, CACHE_TAG_VEHICLES, buildDriverCacheTag(driverId)],
        ttlSeconds: 20,
        staleWhileRevalidateSeconds: 40,
        scopeKey: session.userId,
      },
      async () => {
        const driver = await prisma.driver.findUnique({
          where: { id: driverId },
          include: {
            primaryVehicle: {
              include: {
                maintenanceRecords: {
                  orderBy: { createdAt: 'desc' },
                  take: 20,
                },
                inspections: {
                  orderBy: { createdAt: 'desc' },
                  take: 10,
                },
                fuelLogs: {
                  orderBy: { date: 'desc' },
                  take: 5,
                },
                vehicleDocuments: {
                  take: 10,
                },
              },
            },
          },
        });

        if (!driver || !driver.primaryVehicle) {
          return {
            hasAssignedVehicle: false,
            vehicle: null,
            message: 'No vehicle is currently assigned to this driver account.',
          };
        }

        const vehicle = driver.primaryVehicle;
        const now = new Date();

        const currentOdo = vehicle.currentOdometerKm || 0;
        const nextServiceKm = vehicle.nextServiceDueKm;
        const kmUntilService = nextServiceKm ? Math.max(0, nextServiceKm - currentOdo) : null;

        const nextServiceDate = vehicle.nextServiceDueDate;
        const daysUntilService = nextServiceDate
          ? Math.ceil((new Date(nextServiceDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          : null;

        const isIstimaraExpiring = vehicle.istimaraExpiry
          ? new Date(vehicle.istimaraExpiry).getTime() - now.getTime() < 30 * 24 * 60 * 60 * 1000
          : false;

        const isMvpiExpiring = vehicle.nextMvpiDate
          ? new Date(vehicle.nextMvpiDate).getTime() - now.getTime() < 30 * 24 * 60 * 60 * 1000
          : false;

        const activeMaintenance = vehicle.maintenanceRecords.filter(
          r => r.status === 'SCHEDULED' || r.status === 'IN_PROGRESS' || r.status === 'OVERDUE'
        );

        const lastInspection = vehicle.inspections[0] || null;

        return {
          hasAssignedVehicle: true,
          driverName: `${driver.firstName} ${driver.lastName}`,
          driverEmployeeId: driver.employeeId,
          vehicle: {
            id: vehicle.id,
            fleetNumber: vehicle.fleetNumber,
            make: vehicle.make,
            model: vehicle.model,
            year: vehicle.year,
            color: vehicle.color,
            vehicleType: vehicle.vehicleType,
            status: vehicle.status,
            photoUrl: vehicle.photoUrl,
            licensePlate: vehicle.licensePlate,
            currentOdometerKm: currentOdo,
            lastOdometerUpdate: vehicle.lastOdometerUpdate,
            fuelType: vehicle.fuelType,
            tankCapacityLiters: vehicle.tankCapacityLiters,
            transmissionType: vehicle.transmissionType,
            capacity: vehicle.capacity,
            istimaraExpiry: vehicle.istimaraExpiry,
            nextMvpiDate: vehicle.nextMvpiDate,
            mvpiResult: vehicle.mvpiResult,
            insuranceExpiryDate: vehicle.insuranceExpiryDate,
            insuranceProvider: vehicle.insuranceProvider,
            tgaOperationCardExpiry: vehicle.tgaOperationCardExpiry,
            nextServiceDueKm: vehicle.nextServiceDueKm,
            nextServiceDueDate: vehicle.nextServiceDueDate,
            oilChangeKm: vehicle.oilChangeKm,
            tireChangeKm: vehicle.tireChangeKm,
          },
          health: {
            kmUntilService,
            daysUntilService,
            isServiceDue: (kmUntilService !== null && kmUntilService <= 500) || (daysUntilService !== null && daysUntilService <= 7),
            isIstimaraExpiring,
            isMvpiExpiring,
            activeMaintenanceCount: activeMaintenance.length,
            lastInspectionDate: lastInspection?.date || null,
            lastInspectionResult: lastInspection?.overallResult || null,
          },
          maintenanceRecords: vehicle.maintenanceRecords,
          inspections: vehicle.inspections,
          fuelLogs: vehicle.fuelLogs,
          documents: vehicle.vehicleDocuments,
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch assigned vehicle maintenance:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

