import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVERS,
  CACHE_TAG_DRIVER_ALL,
  invalidateApiCacheTags,
} from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';
import {
  buildDriverDocumentChecklist,
  parseDriverDocumentInput,
  summarizeDriverDocumentChecklist,
} from '@/lib/driver-documents';
import { saveDriverDocumentRecord } from '@/lib/driver-document-store';

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const authError = await authenticate(request);
  if (authError) {
    return authError;
  }

  try {
    const { id } = await params;

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVERS, CACHE_TAG_DRIVER_ALL, buildDriverCacheTag(id)],
        ttlSeconds: 30,
        staleWhileRevalidateSeconds: 60,
      },
      async () => {
        const driver = await prisma.driver.findUnique({
          where: { id },
          include: {
            documents: { orderBy: { createdAt: 'desc' } },
          },
        });

        if (!driver) {
          return NextResponse.json({ error: 'Driver not found' }, { status: 404 });
        }

        const checklist = buildDriverDocumentChecklist(driver, driver.documents);
        const summary = summarizeDriverDocumentChecklist(checklist);

        return {
          documents: driver.documents,
          checklist,
          summary,
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch driver documents:', error);
    return NextResponse.json({ error: 'Failed to fetch driver documents' }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  const authError = await authenticate(request);
  if (authError) {
    return authError;
  }

  try {
    const { id } = await params;
    const rawBody = await request.json();
    const parsedInput = parseDriverDocumentInput(rawBody);
    if (!parsedInput.ok) {
      return NextResponse.json({ error: parsedInput.error }, { status: 400 });
    }

    const driver = await prisma.driver.findUnique({
      where: { id },
      include: {
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!driver) {
      return NextResponse.json({ error: 'Driver not found' }, { status: 404 });
    }

    const savedDocument = await saveDriverDocumentRecord({
      driverId: id,
      driverProfile: driver,
      docType: parsedInput.value.docType,
      title: parsedInput.value.title,
      fileUrl: parsedInput.value.fileUrl,
      referenceNo: parsedInput.value.referenceNo,
      issueDate: parsedInput.value.issueDate,
      expiryDate: parsedInput.value.expiryDate,
      notes: parsedInput.value.notes,
      replaceExistingType: parsedInput.value.replaceExistingType,
    });

    invalidateApiCacheTags([CACHE_TAG_DRIVERS, CACHE_TAG_DRIVER_ALL, buildDriverCacheTag(id)]);

    return NextResponse.json({ document: savedDocument }, { status: 201 });
  } catch (error) {
    console.error('Failed to create driver document:', error);
    return NextResponse.json({ error: 'Failed to save driver document' }, { status: 500 });
  }
}
