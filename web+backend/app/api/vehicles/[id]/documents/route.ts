import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_VEHICLES,
  invalidateApiCacheTags,
} from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const authError = await authenticate(request);
  if (authError) return authError;
  try {
    const { id } = await params;
    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_VEHICLES],
        ttlSeconds: 30,
        staleWhileRevalidateSeconds: 60,
      },
      async () =>
        prisma.vehicleDocument.findMany({
          where: { vehicleId: id },
          orderBy: { createdAt: 'desc' },
        })
    );
  } catch (error) {
    console.error('Document fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch documents' }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  const authError = await authenticate(request);
  if (authError) return authError;
  try {
    const { id } = await params;
    const body = await request.json();

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      return NextResponse.json({ error: 'Document title is required' }, { status: 400 });
    }

    const vehicle = await prisma.vehicle.findUnique({
      where: { id },
      select: { id: true, assignedDriverId: true },
    });

    if (!vehicle) {
      return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });
    }

    const doc = await prisma.vehicleDocument.create({
      data: {
        vehicleId: id,
        documentType: body.documentType || 'OTHER',
        title,
        fileUrl: body.fileUrl || null,
        issueDate: body.issueDate ? new Date(body.issueDate) : null,
        expiryDate: body.expiryDate ? new Date(body.expiryDate) : null,
        issuedBy: body.issuedBy || null,
        referenceNo: body.referenceNo || null,
        notes: body.notes || null,
      },
    });

    const tags = [CACHE_TAG_VEHICLES, CACHE_TAG_DRIVER_ALL];
    if (vehicle.assignedDriverId) {
      tags.push(buildDriverCacheTag(vehicle.assignedDriverId));
    }
    invalidateApiCacheTags(tags);

    return NextResponse.json(doc, { status: 201 });
  } catch (error) {
    console.error('Document create error:', error);
    const message = error instanceof Error ? error.message : 'Failed to create document';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
