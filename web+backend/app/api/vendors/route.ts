import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import {
  generateVendorCode,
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

export async function GET(request: Request) {
  const authenticationError = await authenticate(request);
  if (authenticationError) {
    return authenticationError;
  }

  try {
    const { searchParams } = new URL(request.url);
    const searchQuery = searchParams.get('search')?.trim() || '';
    const statusFilter = searchParams.get('status')?.trim() || '';
    const cityFilter = searchParams.get('city')?.trim() || '';
    const expiringSoonOnly = searchParams.get('expiringSoon') === 'true';

    const whereConditions: Record<string, unknown> = {};

    if (searchQuery) {
      whereConditions.OR = [
        { name: { contains: searchQuery, mode: 'insensitive' } },
        { nameAr: { contains: searchQuery, mode: 'insensitive' } },
        { tradeName: { contains: searchQuery, mode: 'insensitive' } },
        { vendorCode: { contains: searchQuery, mode: 'insensitive' } },
        { contactPerson: { contains: searchQuery, mode: 'insensitive' } },
        { email: { contains: searchQuery, mode: 'insensitive' } },
        { phone: { contains: searchQuery } },
        { crNumber: { contains: searchQuery } },
        { city: { contains: searchQuery, mode: 'insensitive' } },
      ];
    }

    if (statusFilter) {
      whereConditions.status = statusFilter;
    }

    if (cityFilter) {
      whereConditions.city = { contains: cityFilter, mode: 'insensitive' };
    }

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_VENDORS],
        ttlSeconds: 60,
        staleWhileRevalidateSeconds: 120,
      },
      async () => {
        const vendors = await getVendorModel().findMany({
          where: whereConditions,
          include: {
            _count: {
              select: { orders: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        });

        const enrichedVendors = vendors.map((vendor) => {
          const compliance = calculateTransportCompliance({
            crExpiryDate: vendor.crExpiryDate,
            transportLicenseExpiry: vendor.transportLicenseExpiry,
          });

          return {
            ...vendor,
            compliance,
          };
        });

        const filteredVendors = expiringSoonOnly
          ? enrichedVendors.filter(
              (vendor) => vendor.compliance.hasExpiringSoonDocuments || vendor.compliance.hasExpiredDocuments
            )
          : enrichedVendors;

        const totalFleetCapacity = vendors.reduce((accumulator, currentVendor) => {
          return accumulator + (currentVendor.fleetSize || 0);
        }, 0);

        const activeCarriersCount = vendors.filter((vendor) => vendor.status === 'ACTIVE').length;

        const expiringLicensesCount = enrichedVendors.filter(
          (vendor) => vendor.compliance.hasExpiringSoonDocuments || vendor.compliance.hasExpiredDocuments
        ).length;

        return {
          vendors: filteredVendors,
          summary: {
            totalCount: vendors.length,
            activeCount: activeCarriersCount,
            totalFleetCapacity,
            expiringLicensesCount,
          },
        };
      }
    );
  } catch (error) {
    console.error('Failed to fetch outsourced fleet providers:', error);
    return NextResponse.json({ error: 'Failed to fetch outsourced fleet providers' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const authenticationError = await authenticate(request);
  if (authenticationError) {
    return authenticationError;
  }

  try {
    const requestBody = await request.json();
    const normalizedData = normalizeVendorInput(requestBody);

    if (!normalizedData.name) {
      return NextResponse.json({ error: 'Fleet provider name is required' }, { status: 400 });
    }

    if (!normalizedData.contactPerson) {
      return NextResponse.json({ error: 'Primary contact person is required' }, { status: 400 });
    }

    if (!normalizedData.phone) {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
    }

    if (normalizedData.crNumber && !validateSaudiCrNumber(normalizedData.crNumber)) {
      return NextResponse.json(
        { error: 'Commercial Registration (CR) must be exactly 10 digits' },
        { status: 400 }
      );
    }

    if (normalizedData.vatNumber && !validateZatcaVatNumber(normalizedData.vatNumber)) {
      return NextResponse.json(
        { error: 'VAT number must be exactly 15 digits' },
        { status: 400 }
      );
    }

    if (normalizedData.ibanNumber && !validateSaudiIban(normalizedData.ibanNumber)) {
      return NextResponse.json(
        { error: 'Saudi IBAN must start with SA followed by 22 digits' },
        { status: 400 }
      );
    }

    if (normalizedData.crNumber) {
      const existingWithCr = await getVendorModel().findUnique({
        where: { crNumber: normalizedData.crNumber },
      });
      if (existingWithCr) {
        return NextResponse.json(
          { error: 'A fleet provider with this Commercial Registration number already exists' },
          { status: 409 }
        );
      }
    }

    const latestVendor = await getVendorModel().findFirst({
      orderBy: { vendorCode: 'desc' },
      select: { vendorCode: true },
    });

    const vendorCode = generateVendorCode(latestVendor?.vendorCode);

    const createdVendor = await getVendorModel().create({
      data: {
        vendorCode,
        ...normalizedData,
      },
    });

    invalidateApiCacheTags([CACHE_TAG_VENDORS, CACHE_TAG_STATS, CACHE_TAG_ORDERS]);

    return NextResponse.json(createdVendor, { status: 201 });
  } catch (error) {
    console.error('Failed to create outsourced fleet provider:', error);
    return NextResponse.json({ error: 'Failed to create outsourced fleet provider' }, { status: 500 });
  }
}
