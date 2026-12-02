import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import { leaveBalance, leaveDaysInYear } from '@/lib/leave-balance';
import { getPlatformSettings } from '@/lib/platform-settings';
import { buildYearLeaveWindow, summarizeStatusCounts } from '@/lib/admin-stats';
import { CACHE_TAG_STATS } from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

export async function GET(request: Request) {
  const authError = await authenticate(request);
  if (authError) return authError;

  try {
    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_STATS],
        ttlSeconds: 15,
        staleWhileRevalidateSeconds: 30,
      },
      async () => {
    const currentYear = new Date().getUTCFullYear();
    const { yearStart, yearEnd } = buildYearLeaveWindow(currentYear);

    const [
      driverGroups,
      vehicleGroups,
      customerGroups,
      orderGroups,
      recentOrders,
      pendingLeavesCount,
      pendingExpensesCount,
      pendingExpensesSum,
      pendingMaintenanceCount,
      pendingLeaves,
      pendingExpenses,
      pendingMaintenance,
      settings,
    ] = await Promise.all([
      prisma.driver.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.vehicle.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.customer.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.order.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { companyName: true, accountNumber: true } },
          driver: { select: { firstName: true, lastName: true } },
          locations: {
            orderBy: { sequence: 'asc' },
            select: { type: true, city: true, address: true },
          },
        },
      }),
      prisma.driverLeave.count({ where: { status: 'PENDING' } }),
      prisma.driverExpense.count({ where: { status: 'PENDING' } }),
      prisma.driverExpense.aggregate({
        where: { status: 'PENDING' },
        _sum: { amount: true },
      }),
      prisma.maintenanceRecord.count({
        where: { status: { in: ['SCHEDULED', 'OVERDUE'] } },
      }),
      prisma.driverLeave.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 10,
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
      }),
      prisma.driverExpense.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 10,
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
      }),
      prisma.maintenanceRecord.findMany({
        where: { status: { in: ['SCHEDULED', 'OVERDUE'] } },
        orderBy: { createdAt: 'desc' },
        take: 10,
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
      }),
      getPlatformSettings(),
    ]);

    const driverSummary = summarizeStatusCounts(driverGroups);
    const vehicleSummary = summarizeStatusCounts(vehicleGroups);
    const customerSummary = summarizeStatusCounts(customerGroups);
    const orderSummary = summarizeStatusCounts(orderGroups);

    const formattedLeaves = pendingLeaves.map((leaveItem) => {
      const allowance = leaveItem.driver.usePlatformLeaveAllowance
        ? settings.defaultAnnualLeaveDays
        : (leaveItem.driver.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays);
      const balance = leaveBalance(leaveItem.driver.leaves, allowance, currentYear);
      const days = leaveDaysInYear(leaveItem, currentYear);

      return {
        id: leaveItem.id,
        type: 'LEAVE' as const,
        status: leaveItem.status,
        createdAt: leaveItem.createdAt,
        driver: {
          id: leaveItem.driver.id,
          name: `${leaveItem.driver.firstName} ${leaveItem.driver.lastName}`,
          employeeId: leaveItem.driver.employeeId,
          phone: leaveItem.driver.phone,
          profilePhotoUrl: leaveItem.driver.profilePhotoUrl,
        },
        leaveDetails: {
          startDate: leaveItem.startDate,
          endDate: leaveItem.endDate,
          daysCount: days,
          reason: leaveItem.reason,
          remainingAllowance: balance.remaining,
          totalAllowance: balance.allowance,
        },
      };
    });

    const formattedExpenses = pendingExpenses.map((expense) => ({
      id: expense.id,
      type: 'EXPENSE' as const,
      status: expense.status,
      createdAt: expense.createdAt,
      driver: {
        id: expense.driver.id,
        name: `${expense.driver.firstName} ${expense.driver.lastName}`,
        employeeId: expense.driver.employeeId,
        phone: expense.driver.phone,
        profilePhotoUrl: expense.driver.profilePhotoUrl,
      },
      expenseDetails: {
        category: expense.category,
        amount: expense.amount,
        description: expense.description,
        receiptUrl: expense.receiptUrl,
        date: expense.date,
        orderId: expense.orderId,
        trackingNumber: expense.order?.trackingNumber || null,
      },
    }));

    const formattedMaintenance = pendingMaintenance.map((record) => ({
      id: record.id,
      type: 'MAINTENANCE' as const,
      status: record.status,
      createdAt: record.createdAt,
      driver: record.vehicle.assignedDriver
        ? {
            id: record.vehicle.assignedDriver.id,
            name: `${record.vehicle.assignedDriver.firstName} ${record.vehicle.assignedDriver.lastName}`,
            employeeId: record.vehicle.assignedDriver.employeeId,
            phone: record.vehicle.assignedDriver.phone,
            profilePhotoUrl: record.vehicle.assignedDriver.profilePhotoUrl,
          }
        : {
            id: record.vehicle.id,
            name: `${record.vehicle.make} ${record.vehicle.model}`,
            employeeId: record.vehicle.fleetNumber,
            phone: record.vehicle.licensePlate,
            profilePhotoUrl: record.vehicle.photoUrl,
          },
      maintenanceDetails: {
        vehicleId: record.vehicle.id,
        vehicleName: `${record.vehicle.make} ${record.vehicle.model}`,
        fleetNumber: record.vehicle.fleetNumber,
        licensePlate: record.vehicle.licensePlate,
        maintenanceType: record.type,
        title: record.title,
        description: record.description,
        odometerAtService: record.odometerAtService,
        scheduledDate: record.scheduledDate,
        notes: record.notes,
      },
    }));

    const unifiedRequests = [...formattedLeaves, ...formattedExpenses, ...formattedMaintenance].sort(
      (first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
    );

    return {
      drivers: {
        total: driverSummary.total,
        active: driverSummary.byStatus.ACTIVE ?? 0,
      },
      vehicles: {
        total: vehicleSummary.total,
        active: vehicleSummary.byStatus.ACTIVE ?? 0,
        inMaintenance: vehicleSummary.byStatus.IN_MAINTENANCE ?? 0,
      },
      customers: {
        total: customerSummary.total,
        active: customerSummary.byStatus.ACTIVE ?? 0,
      },
      orders: {
        total: orderSummary.total,
        pending: orderSummary.byStatus.PENDING ?? 0,
        inTransit: orderSummary.byStatus.IN_TRANSIT ?? 0,
        delivered: orderSummary.byStatus.DELIVERED ?? 0,
        cancelled: orderSummary.byStatus.CANCELLED ?? 0,
      },
      recentOrders,
      requests: {
        pendingLeaves: pendingLeavesCount,
        pendingExpenses: pendingExpensesCount,
        pendingMaintenance: pendingMaintenanceCount,
        totalPending: pendingLeavesCount + pendingExpensesCount + pendingMaintenanceCount,
        pendingExpensesAmount: pendingExpensesSum._sum.amount || 0,
        items: unifiedRequests,
      },
    };
      }
    );
  } catch (error) {
    console.error('Failed to fetch admin stats:', error);
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
  }
}
