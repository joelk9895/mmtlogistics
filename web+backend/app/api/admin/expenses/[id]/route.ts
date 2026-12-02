import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_EXPENSES,
  CACHE_TAG_REQUESTS,
  CACHE_TAG_STATS,
  invalidateApiCacheTags,
} from '@/lib/api-cache';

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
    const { status } = body;

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const expense = await prisma.driverExpense.update({
      where: { id },
      data: { status },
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

    invalidateApiCacheTags([
      CACHE_TAG_EXPENSES,
      CACHE_TAG_REQUESTS,
      CACHE_TAG_STATS,
      CACHE_TAG_DRIVER_ALL,
    ]);

    return NextResponse.json({ expense });
  } catch (error) {
    console.error('Failed to update expense status:', error);
    return NextResponse.json({ error: 'Failed to update expense' }, { status: 500 });
  }
}

