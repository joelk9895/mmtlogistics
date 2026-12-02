import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import {
  normalizeVendorInput,
  validateSaudiCrNumber,
  validateZatcaVatNumber,
  validateSaudiIban,
  calculateTransportCompliance,
} from '@/lib/vendor';
import { CACHE_TAG_ORDERS, CACHE_TAG_STATS, CACHE_TAG_VENDORS, invalidateApiCacheTags } from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';

function getVendorModel() {
  if (prisma.vendor) {
    return prisma.vendor;
  }
  const directClient = new PrismaClient();
  return directClient.vendor;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authenticationError = await authenticate(request);
  if (authenticationError) {
    return authenticationError;
  }

  try {
    const { id } = await context.params;

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_VENDORS, CACHE_TAG_ORDERS],
        ttlSeconds: 60,
        staleWhileRevalidateSeconds: 120,
      },
      async () => {
        const vendor = await getVendorModel().findUnique({
          where: { id },
          include: {
            orders: {
              orderBy: { createdAt: 'desc' },
              take: 20,
              select: {
                id: true,
                trackingNumber: true,
                status: true,
                createdAt: true,
                pickupCity: true,
                dropoffCity: true,
                externalDriverName: true,
                externalVehicleNumber: true,
                totalAmount: true,
                costAmount: true,
              },
            },
            _count: {
              select: { orders: true },
            },
          },
        });

        if (!vendor) {
          return NextResponse.json({ error: 'Fleet provider not found' }, { status: 404 });
        }

        const compliance = calculateTransportCompliance({
          crExpiryDate: vendor.crExpiryDate,
          transportLicenseExpiry: vendor.transportLicenseExpiry,
        });

        return {
          ...vendor,
          compliance,
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch fleet provider:', error);
    return NextResponse.json({ error: 'Failed to fetch fleet provider' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authenticationError = await authenticate(request);
  if (authenticationError) {
    return authenticationError;
  }

  try {
    const { id } = await context.params;

    const existingVendor = await getVendorModel().findUnique({
      where: { id },
    });

    if (!existingVendor) {
      return NextResponse.json({ error: 'Fleet provider not found' }, { status: 404 });
    }

    const requestBody = await request.json();
    const normalizedData = normalizeVendorInput({
      ...existingVendor,
      ...requestBody,
    });

    if (requestBody.crNumber !== undefined && normalizedData.crNumber) {
      if (!validateSaudiCrNumber(normalizedData.crNumber)) {
        return NextResponse.json(
          { error: 'Commercial Registration (CR) must be exactly 10 digits' },
          { status: 400 }
        );
      }

      if (normalizedData.crNumber !== existingVendor.crNumber) {
        const conflictingVendor = await getVendorModel().findUnique({
          where: { crNumber: normalizedData.crNumber },
        });
        if (conflictingVendor && conflictingVendor.id !== id) {
          return NextResponse.json(
            { error: 'Another fleet provider with this CR number already exists' },
            { status: 409 }
          );
        }
      }
    }

    if (requestBody.vatNumber !== undefined && normalizedData.vatNumber) {
      if (!validateZatcaVatNumber(normalizedData.vatNumber)) {
        return NextResponse.json(
          { error: 'VAT number must be exactly 15 digits' },
          { status: 400 }
        );
      }
    }

    if (requestBody.ibanNumber !== undefined && normalizedData.ibanNumber) {
      if (!validateSaudiIban(normalizedData.ibanNumber)) {
        return NextResponse.json(
          { error: 'Saudi IBAN must start with SA followed by 22 digits' },
          { status: 400 }
        );
      }
    }

    const updatedVendor = await getVendorModel().update({
      where: { id },
      data: normalizedData,
    });

    invalidateApiCacheTags([CACHE_TAG_VENDORS, CACHE_TAG_STATS, CACHE_TAG_ORDERS]);

    return NextResponse.json(updatedVendor);
  } catch (error) {
    console.error('Failed to update fleet provider:', error);
    return NextResponse.json({ error: 'Failed to update fleet provider' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authenticationError = await authenticate(request);
  if (authenticationError) {
    return authenticationError;
  }

  try {
    const { id } = await context.params;

    const existingVendor = await getVendorModel().findUnique({
      where: { id },
      include: {
        _count: {
          select: { orders: true },
        },
      },
    });

    if (!existingVendor) {
      return NextResponse.json({ error: 'Fleet provider not found' }, { status: 404 });
    }

    const hasLinkedOrders = existingVendor._count.orders > 0;

    if (hasLinkedOrders) {
      const deactivatedVendor = await getVendorModel().update({
        where: { id },
        data: { status: 'INACTIVE' },
      });
      invalidateApiCacheTags([CACHE_TAG_VENDORS, CACHE_TAG_STATS, CACHE_TAG_ORDERS]);
      return NextResponse.json({
        success: true,
        deactivated: true,
        message: 'Fleet provider has linked orders and was deactivated instead of deleted.',
        vendor: deactivatedVendor,
      });
    }

    await getVendorModel().delete({
      where: { id },
    });

    invalidateApiCacheTags([CACHE_TAG_VENDORS, CACHE_TAG_STATS, CACHE_TAG_ORDERS]);

    return NextResponse.json({
      success: true,
      deleted: true,
      message: 'Fleet provider successfully deleted.',
    });
  } catch (error) {
    console.error('Failed to delete fleet provider:', error);
    return NextResponse.json({ error: 'Failed to delete fleet provider' }, { status: 500 });
  }
}
