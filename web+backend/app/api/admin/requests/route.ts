import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { leaveBalance, leaveDaysInYear } from '@/lib/leave-balance';
import { getPlatformSettings } from '@/lib/platform-settings';
import { buildYearLeaveWindow } from '@/lib/admin-stats';
import { CACHE_TAG_REQUESTS } from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
type ExpenseStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface FormattedRequestItem {
  id: string;
  type: 'LEAVE' | 'EXPENSE' | 'MAINTENANCE';
  status: string;
  createdAt: Date;
  driver: {
    id: string;
    name: string;
    employeeId: string;
    phone: string;
    profilePhotoUrl: string | null;
  };
  leaveDetails?: {
    startDate: Date;
    endDate: Date;
    daysCount: number;
    reason: string;
    remainingAllowance: number;
    totalAllowance: number;
  };
  expenseDetails?: {
    category: string;
    amount: number;
    description: string | null;
    receiptUrl: string | null;
    date: Date;
    orderId: string | null;
    trackingNumber: string | null;
  };
  maintenanceDetails?: {
    vehicleId: string;
    vehicleName: string;
    fleetNumber: string;
    licensePlate: string;
    maintenanceType: string;
    title: string;
    description: string | null;
    odometerAtService: number | null;
    scheduledDate: Date | null;
    notes: string | null;
  };
}

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const filterStatus = searchParams.get('status') || 'PENDING';
    const filterType = searchParams.get('type') || 'ALL'; // 'ALL' | 'LEAVE' | 'EXPENSE' | 'MAINTENANCE'
    const limit = parseInt(searchParams.get('limit') || '30', 10);

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_REQUESTS],
        ttlSeconds: 10,
        staleWhileRevalidateSeconds: 20,
      },
      async () => {

    const currentYear = new Date().getUTCFullYear();
    const { yearStart, yearEnd } = buildYearLeaveWindow(currentYear);

    const [
      settings,
      pendingLeavesCount,
      pendingExpensesCount,
      pendingExpensesSum,
      pendingMaintenanceCount,
      leaves,
      expenses,
      maintenanceRecords,
    ] = await Promise.all([
      getPlatformSettings(),
      prisma.driverLeave.count({ where: { status: 'PENDING' } }),
      prisma.driverExpense.count({ where: { status: 'PENDING' } }),
      prisma.driverExpense.aggregate({
        where: { status: 'PENDING' },
        _sum: { amount: true },
      }),
      prisma.maintenanceRecord.count({
        where: { status: { in: ['SCHEDULED', 'OVERDUE'] } },
      }),
      filterType === 'ALL' || filterType === 'LEAVE'
        ? prisma.driverLeave.findMany({
            where: filterStatus === 'ALL' ? {} : { status: filterStatus as LeaveStatus },
            orderBy: { createdAt: 'desc' },
            take: limit,
            include: {
              driver: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  employeeId: true,
                  phone: true,
                  profilePhotoUrl: true,
                  annualLeaveAllowance: true,
                  usePlatformLeaveAllowance: true,
                  leaves: {
                    where: {
                      status: 'APPROVED',
                      endDate: { gte: yearStart },
                      startDate: { lte: yearEnd },
                    },
                    select: {
                      startDate: true,
                      endDate: true,
                      status: true,
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      filterType === 'ALL' || filterType === 'EXPENSE'
        ? prisma.driverExpense.findMany({
            where: filterStatus === 'ALL' ? {} : { status: filterStatus as ExpenseStatus },
            orderBy: { createdAt: 'desc' },
            take: limit,
            include: {
              driver: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  employeeId: true,
                  phone: true,
                  profilePhotoUrl: true,
                },
              },
              order: {
                select: {
                  id: true,
                  trackingNumber: true,
                },
              },
            },
          })
        : Promise.resolve([]),
      filterType === 'ALL' || filterType === 'MAINTENANCE'
        ? prisma.maintenanceRecord.findMany({
            where: filterStatus === 'ALL' ? {} : { status: { in: ['SCHEDULED', 'OVERDUE'] } },
            orderBy: { createdAt: 'desc' },
            take: limit,
            include: {
              vehicle: {
                select: {
                  id: true,
                  fleetNumber: true,
                  make: true,
                  model: true,
                  licensePlate: true,
                  photoUrl: true,
                  assignedDriver: {
                    select: {
                      id: true,
                      firstName: true,
                      lastName: true,
                      employeeId: true,
                      phone: true,
                      profilePhotoUrl: true,
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const leaveItems: FormattedRequestItem[] = leaves.map((l) => {
      const allowance = l.driver.usePlatformLeaveAllowance
        ? settings.defaultAnnualLeaveDays
        : (l.driver.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays);
      const balance = leaveBalance(l.driver.leaves, allowance, currentYear);
      const days = leaveDaysInYear(l, currentYear);

      return {
        id: l.id,
        type: 'LEAVE' as const,
        status: l.status,
        createdAt: l.createdAt,
        driver: {
          id: l.driver.id,
          name: `${l.driver.firstName} ${l.driver.lastName}`,
          employeeId: l.driver.employeeId,
          phone: l.driver.phone,
          profilePhotoUrl: l.driver.profilePhotoUrl,
        },
        leaveDetails: {
          startDate: l.startDate,
          endDate: l.endDate,
          daysCount: days,
          reason: l.reason,
          remainingAllowance: balance.remaining,
          totalAllowance: balance.allowance,
        },
      };
    });

    const expenseItems: FormattedRequestItem[] = expenses.map((e) => ({
      id: e.id,
      type: 'EXPENSE' as const,
      status: e.status,
      createdAt: e.createdAt,
      driver: {
        id: e.driver.id,
        name: `${e.driver.firstName} ${e.driver.lastName}`,
        employeeId: e.driver.employeeId,
        phone: e.driver.phone,
        profilePhotoUrl: e.driver.profilePhotoUrl,
      },
      expenseDetails: {
        category: e.category,
        amount: e.amount,
        description: e.description,
        receiptUrl: e.receiptUrl,
        date: e.date,
        orderId: e.orderId,
        trackingNumber: e.order?.trackingNumber || null,
      },
    }));

    const maintenanceItems: FormattedRequestItem[] = maintenanceRecords.map((m) => ({
      id: m.id,
      type: 'MAINTENANCE' as const,
      status: m.status,
      createdAt: m.createdAt,
      driver: m.vehicle.assignedDriver ? {
        id: m.vehicle.assignedDriver.id,
        name: `${m.vehicle.assignedDriver.firstName} ${m.vehicle.assignedDriver.lastName}`,
        employeeId: m.vehicle.assignedDriver.employeeId,
        phone: m.vehicle.assignedDriver.phone,
        profilePhotoUrl: m.vehicle.assignedDriver.profilePhotoUrl,
      } : {
        id: m.vehicle.id,
        name: `${m.vehicle.make} ${m.vehicle.model}`,
        employeeId: m.vehicle.fleetNumber,
        phone: m.vehicle.licensePlate,
        profilePhotoUrl: m.vehicle.photoUrl,
      },
      maintenanceDetails: {
        vehicleId: m.vehicle.id,
        vehicleName: `${m.vehicle.make} ${m.vehicle.model}`,
        fleetNumber: m.vehicle.fleetNumber,
        licensePlate: m.vehicle.licensePlate,
        maintenanceType: m.type,
        title: m.title,
        description: m.description,
        odometerAtService: m.odometerAtService,
        scheduledDate: m.scheduledDate,
        notes: m.notes,
      },
    }));

    // Merge and sort by createdAt descending
    const items = [...leaveItems, ...expenseItems, ...maintenanceItems].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return {
      items,
      summary: {
        pendingLeaves: pendingLeavesCount,
        pendingExpenses: pendingExpensesCount,
        pendingMaintenance: pendingMaintenanceCount,
        totalPending: pendingLeavesCount + pendingExpensesCount + pendingMaintenanceCount,
        pendingExpensesAmount: pendingExpensesSum._sum.amount || 0,
      },
    };
      }
    );
  } catch (error) {
    console.error('Failed to fetch admin requests:', error);
    return NextResponse.json({ error: 'Failed to fetch requests' }, { status: 500 });
  }
}
