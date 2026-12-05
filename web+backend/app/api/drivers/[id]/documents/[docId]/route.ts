import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVERS,
  CACHE_TAG_DRIVER_ALL,
  invalidateApiCacheTags,
} from '@/lib/api-cache';

type RouteParams = { params: Promise<{ id: string; docId: string }> };

export async function DELETE(request: Request, { params }: RouteParams) {
  const authError = await authenticate(request);
  if (authError) {
    return authError;
  }

  try {
    const { id, docId } = await params;

    const existing = await prisma.driverDocument.findFirst({
      where: { id: docId, driverId: id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    await prisma.driverDocument.delete({
      where: { id: docId },
    });

    if (existing.docType === 'MEDICAL_CERTIFICATE') {
      const driver = await prisma.driver.findUnique({
        where: { id },
        select: { medicalCertificateUrl: true },
      });

      if (driver?.medicalCertificateUrl && driver.medicalCertificateUrl === existing.fileUrl) {
        const fallbackMedical = await prisma.driverDocument.findFirst({
          where: { driverId: id, docType: 'MEDICAL_CERTIFICATE' },
          orderBy: { createdAt: 'desc' },
        });
        await prisma.driver.update({
          where: { id },
          data: { medicalCertificateUrl: fallbackMedical?.fileUrl ?? null },
        });
      }
    }

    invalidateApiCacheTags([CACHE_TAG_DRIVERS, CACHE_TAG_DRIVER_ALL, buildDriverCacheTag(id)]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete driver document:', error);
    return NextResponse.json({ error: 'Failed to delete driver document' }, { status: 500 });
  }
}
