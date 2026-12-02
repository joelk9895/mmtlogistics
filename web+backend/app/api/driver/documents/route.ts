import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVERS,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_VEHICLES,
  invalidateApiCacheTags,
} from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';
import { OPERATIONAL_ROLES, isRoleAuthorized } from '@/lib/auth-policy';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isRoleAuthorized(session.role, OPERATIONAL_ROLES)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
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
      return NextResponse.json({ error: 'No associated driver account' }, { status: 400 });
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVER_ALL, buildDriverCacheTag(driverId), CACHE_TAG_VEHICLES],
        ttlSeconds: 30,
        staleWhileRevalidateSeconds: 60,
        scopeKey: session.userId,
      },
      async () => {
        const driver = await prisma.driver.findUnique({
          where: { id: driverId },
          include: {
            documents: { orderBy: { createdAt: 'desc' } },
            primaryVehicle: {
              include: {
                vehicleDocuments: { orderBy: { createdAt: 'desc' } },
              },
            },
          },
        });

        if (!driver) {
          return NextResponse.json({ error: 'Driver not found' }, { status: 404 });
        }

        const identityDocs = {
          iqamaNumber: driver.iqamaNumber,
          iqamaExpiryDate: driver.iqamaExpiryDate,
          nationalIdNumber: driver.nationalIdNumber,
          licenseNumber: driver.licenseNumber,
          licenseType: driver.licenseType,
          licenseExpiryDate: driver.licenseExpiryDate,
          tgaCardNumber: driver.tgaCardNumber,
          tgaCardExpiry: driver.tgaCardExpiry,
          medicalCertExpiry: driver.medicalCertExpiry,
          medicalCertificateUrl: driver.medicalCertificateUrl,
          medicalFitness: driver.medicalFitness,
        };

        return {
          driverDocuments: driver.documents,
          identityOverview: identityDocs,
          vehicle: driver.primaryVehicle ? {
            id: driver.primaryVehicle.id,
            licensePlate: driver.primaryVehicle.licensePlate,
            make: driver.primaryVehicle.make,
            model: driver.primaryVehicle.model,
            year: driver.primaryVehicle.year,
            vehicleDocuments: driver.primaryVehicle.vehicleDocuments,
            istimaraExpiry: driver.primaryVehicle.istimaraExpiry,
          } : null,
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch documents:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isRoleAuthorized(session.role, OPERATIONAL_ROLES)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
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
      return NextResponse.json({ error: 'No associated driver account' }, { status: 400 });
    }

    const body = await request.json();
    const { docType, title, fileUrl, referenceNo, issueDate, expiryDate, notes, forVehicle } = body;

    if (!title) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    if (forVehicle) {
      const driver = await prisma.driver.findUnique({
        where: { id: driverId },
        select: { primaryVehicle: { select: { id: true } } },
      });

      if (!driver?.primaryVehicle) {
        return NextResponse.json({ error: 'No primary vehicle assigned to driver' }, { status: 400 });
      }

      const vehicleDoc = await prisma.vehicleDocument.create({
        data: {
          vehicleId: driver.primaryVehicle.id,
          documentType: docType || 'OTHER',
          title,
          fileUrl: fileUrl || null,
          referenceNo: referenceNo || null,
          issueDate: issueDate ? new Date(issueDate) : null,
          expiryDate: expiryDate ? new Date(expiryDate) : null,
          notes: notes || null,
        },
      });

      invalidateApiCacheTags([buildDriverCacheTag(driverId), CACHE_TAG_DRIVER_ALL, CACHE_TAG_VEHICLES]);
      return NextResponse.json({ success: true, document: vehicleDoc });
    }

    const driverDoc = await prisma.driverDocument.create({
      data: {
        driverId,
        docType: docType || 'OTHER',
        title,
        fileUrl: fileUrl || null,
        referenceNo: referenceNo || null,
        issueDate: issueDate ? new Date(issueDate) : null,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        notes: notes || null,
      },
    });

    invalidateApiCacheTags([buildDriverCacheTag(driverId), CACHE_TAG_DRIVER_ALL, CACHE_TAG_DRIVERS]);
    return NextResponse.json({ success: true, document: driverDoc });
  } catch (error) {
    console.error('Failed to save document:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
