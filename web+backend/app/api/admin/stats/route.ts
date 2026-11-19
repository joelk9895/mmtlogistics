import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import { leaveBalance, leaveDaysInYear } from '@/lib/leave-balance';
import { getPlatformSettings } from '@/lib/platform-settings';

export async function GET(request: Request) {
  const authError = await authenticate(request);
  if (authError) return authError;

  try {
    const currentYear = new Date().getUTCFullYear();

    const [
      totalDrivers,
      activeDrivers,
      totalVehicles,
      activeVehicles,
      vehiclesInMaintenance,
      totalCustomers,
      activeCustomers,
      totalOrders,
      pendingOrders,
      inTransitOrders,
      deliveredOrders,
      cancelledOrders,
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
      prisma.driver.count(),
      prisma.driver.count({ where: { status: 'ACTIVE' } }),
      prisma.vehicle.count(),
      prisma.vehicle.count({ where: { status: 'ACTIVE' } }),
      prisma.vehicle.count({ where: { status: 'IN_MAINTENANCE' } }),
      prisma.customer.count(),
      prisma.customer.count({ where: { status: 'ACTIVE' } }),
      prisma.order.count(),
      prisma.order.count({ where: { status: 'PENDING' } }),
      prisma.order.count({ where: { status: 'IN_TRANSIT' } }),
      prisma.order.count({ where: { status: 'DELIVERED' } }),
      prisma.order.count({ where: { status: 'CANCELLED' } }),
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

    const formattedLeaves = pendingLeaves.map((l) => {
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

    const formattedExpenses = pendingExpenses.map((e) => ({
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

    const formattedMaintenance = pendingMaintenance.map((m) => ({
      id: m.id,
      type: 'MAINTENANCE' as const,
      status: m.status,
      createdAt: m.createdAt,
      driver: m.vehicle.assignedDriver
        ? {
            id: m.vehicle.assignedDriver.id,
            name: `${m.vehicle.assignedDriver.firstName} ${m.vehicle.assignedDriver.lastName}`,
            employeeId: m.vehicle.assignedDriver.employeeId,
            phone: m.vehicle.assignedDriver.phone,
            profilePhotoUrl: m.vehicle.assignedDriver.profilePhotoUrl,
          }
        : {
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

    const unifiedRequests = [...formattedLeaves, ...formattedExpenses, ...formattedMaintenance].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return NextResponse.json({
      drivers: { total: totalDrivers, active: activeDrivers },
      vehicles: { total: totalVehicles, active: activeVehicles, inMaintenance: vehiclesInMaintenance },
      customers: { total: totalCustomers, active: activeCustomers },
      orders: {
        total: totalOrders,
        pending: pendingOrders,
        inTransit: inTransitOrders,
        delivered: deliveredOrders,
        cancelled: cancelledOrders,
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
    });
  } catch (error) {
    console.error('Failed to fetch admin stats:', error);
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
  }
}
