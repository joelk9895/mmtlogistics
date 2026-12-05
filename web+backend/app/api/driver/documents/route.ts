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
import {
  buildDriverDocumentChecklist,
  buildIdentityOverviewWithDocumentUrls,
  isValidVehicleDocumentType,
  parseDriverDocumentInput,
  summarizeDriverDocumentChecklist,
} from '@/lib/driver-documents';
import { saveDriverDocumentRecord } from '@/lib/driver-document-store';

async function resolveDriverIdForSession(userId: string, sessionDriverId?: string): Promise<string | null> {
  if (sessionDriverId) {
    return sessionDriverId;
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { driverId: true },
  });
  return user?.driverId || null;
}

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isRoleAuthorized(session.role, OPERATIONAL_ROLES)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const driverId = await resolveDriverIdForSession(session.userId, session.driverId);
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

        const checklist = buildDriverDocumentChecklist(driver, driver.documents);
        const summary = summarizeDriverDocumentChecklist(checklist);
        const identityOverview = buildIdentityOverviewWithDocumentUrls(driver, driver.documents);

        return {
          driverDocuments: driver.documents,
          checklist,
          summary,
          identityOverview,
          vehicle: driver.primaryVehicle
            ? {
                id: driver.primaryVehicle.id,
                fleetNumber: driver.primaryVehicle.fleetNumber,
                licensePlate: driver.primaryVehicle.licensePlate,
                make: driver.primaryVehicle.make,
                model: driver.primaryVehicle.model,
                year: driver.primaryVehicle.year,
                vehicleDocuments: driver.primaryVehicle.vehicleDocuments,
                istimaraNumber: driver.primaryVehicle.istimaraNumber,
                istimaraExpiry: driver.primaryVehicle.istimaraExpiry,
                insuranceProvider: driver.primaryVehicle.insuranceProvider,
                insurancePolicyNo: driver.primaryVehicle.insurancePolicyNo,
                insuranceExpiryDate: driver.primaryVehicle.insuranceExpiryDate,
                tgaOperationCardNumber: driver.primaryVehicle.tgaOperationCardNumber,
                tgaOperationCardExpiry: driver.primaryVehicle.tgaOperationCardExpiry,
                lastMvpiDate: driver.primaryVehicle.lastMvpiDate,
                nextMvpiDate: driver.primaryVehicle.nextMvpiDate,
                mvpiResult: driver.primaryVehicle.mvpiResult,
                waselConnected: driver.primaryVehicle.waselConnected,
              }
            : null,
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

    const driverId = await resolveDriverIdForSession(session.userId, session.driverId);
    if (!driverId) {
      return NextResponse.json({ error: 'No associated driver account' }, { status: 400 });
    }

    const rawBody = await request.json();
    const parsedInput = parseDriverDocumentInput(rawBody);
    if (!parsedInput.ok) {
      return NextResponse.json({ error: parsedInput.error }, { status: 400 });
    }

    const { docType, title, fileUrl, referenceNo, issueDate, expiryDate, notes, forVehicle, replaceExistingType } =
      parsedInput.value;

    if (forVehicle) {
      const driver = await prisma.driver.findUnique({
        where: { id: driverId },
        select: { primaryVehicle: { select: { id: true } } },
      });

      if (!driver?.primaryVehicle) {
        return NextResponse.json({ error: 'No primary vehicle assigned to driver' }, { status: 400 });
      }

      const rawVehicleDocType =
        rawBody && typeof rawBody === 'object' && 'docType' in rawBody && typeof rawBody.docType === 'string'
          ? rawBody.docType
          : 'OTHER';

      if (!isValidVehicleDocumentType(rawVehicleDocType)) {
        return NextResponse.json({ error: 'Unsupported vehicle document type' }, { status: 400 });
      }

      const vehicleDoc = await prisma.vehicleDocument.create({
        data: {
          vehicleId: driver.primaryVehicle.id,
          documentType: rawVehicleDocType,
          title,
          fileUrl,
          referenceNo,
          issueDate,
          expiryDate,
          notes,
        },
      });

      invalidateApiCacheTags([buildDriverCacheTag(driverId), CACHE_TAG_DRIVER_ALL, CACHE_TAG_VEHICLES]);
      return NextResponse.json({ success: true, document: vehicleDoc });
    }

    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
    });

    if (!driver) {
      return NextResponse.json({ error: 'Driver not found' }, { status: 404 });
    }

    const driverDoc = await saveDriverDocumentRecord({
      driverId,
      driverProfile: driver,
      docType,
      title,
      fileUrl,
      referenceNo,
      issueDate,
      expiryDate,
      notes,
      replaceExistingType,
    });

    invalidateApiCacheTags([buildDriverCacheTag(driverId), CACHE_TAG_DRIVER_ALL, CACHE_TAG_DRIVERS]);
    return NextResponse.json({ success: true, document: driverDoc });
  } catch (error) {
    console.error('Failed to save document:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
