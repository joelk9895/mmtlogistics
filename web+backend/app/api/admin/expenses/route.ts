import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';

type ExpenseStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const driverId = searchParams.get('driverId');

    const where: { status?: ExpenseStatus; driverId?: string } = {};
    if (status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      where.status = status as ExpenseStatus;
    }
    if (driverId) {
      where.driverId = driverId;
    }

    const expenses = await prisma.driverExpense.findMany({
      where,
      orderBy: { date: 'desc' },
      take: 50,
      include: {
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeId: true,
            phone: true,
          },
        },
        order: {
          select: {
            id: true,
            trackingNumber: true,
          },
        },
      },
    });

    const pendingCount = await prisma.driverExpense.count({
      where: { status: 'PENDING' },
    });

    const pendingSum = await prisma.driverExpense.aggregate({
      where: { status: 'PENDING' },
      _sum: { amount: true },
    });

    return NextResponse.json({
      expenses,
      summary: {
        pendingCount,
        pendingTotalAmount: pendingSum._sum.amount || 0,
      },
    });
  } catch (error) {
    console.error('Failed to fetch admin expenses:', error);
    return NextResponse.json({ error: 'Failed to fetch expenses' }, { status: 500 });
  }
}
