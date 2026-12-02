import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { CACHE_TAG_REQUESTS } from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || (session.role !== 'ADMIN' && session.role !== 'DISPATCHER')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_REQUESTS],
        ttlSeconds: 10,
        staleWhileRevalidateSeconds: 20,
      },
      async () => {
        const [pendingLeaves, pendingExpenses, pendingMaintenance] = await Promise.all([
          prisma.driverLeave.count({ where: { status: 'PENDING' } }),
          prisma.driverExpense.count({ where: { status: 'PENDING' } }),
          prisma.maintenanceRecord.count({ where: { status: { in: ['SCHEDULED', 'OVERDUE'] } } }),
        ]);

        return {
          pendingLeaves,
          pendingExpenses,
          pendingMaintenance,
          totalPending: pendingLeaves + pendingExpenses + pendingMaintenance,
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch requests summary:', error);
    return NextResponse.json({ error: 'Failed to fetch requests summary' }, { status: 500 });
  }
}
