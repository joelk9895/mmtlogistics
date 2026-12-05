import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/auth';
import { effectiveDriverStatus, isCurrentlyOnLeave } from '@/lib/driver-availability';
import { getPlatformSettings } from '@/lib/platform-settings';
import {
  buildDriverCacheTag,
  CACHE_TAG_DRIVERS,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_STATS,
  invalidateApiCacheTags,
} from '@/lib/api-cache';
import { respondWithCachedPayload } from '@/lib/api-response';
import {
  buildDocumentAttachmentMapFromStored,
  buildDriverDocumentChecklist,
  summarizeDriverDocumentChecklist,
} from '@/lib/driver-documents';
import { syncDriverFormDocumentAttachments } from '@/lib/driver-document-store';

async function generateEmployeeId(): Promise<string> {
  const lastDriver = await prisma.driver.findFirst({
    orderBy: { employeeId: 'desc' },
    select: { employeeId: true },
  });
  if (!lastDriver) return 'DRV-001';
  const lastNum = parseInt(lastDriver.employeeId.replace('DRV-', ''), 10);
  return `DRV-${(lastNum + 1).toString().padStart(3, '0')}`;
}

export async function GET(request: Request) {
  const authError = await authenticate(request);
  if (authError) return authError;
  
  try {
    const { searchParams } = new URL(request.url);
    const isSummary = searchParams.get('view') === 'summary';
    const now = new Date();

    return respondWithCachedPayload(
      request,
      {
        tags: [CACHE_TAG_DRIVERS],
        ttlSeconds: 30,
        staleWhileRevalidateSeconds: 60,
      },
      async () => {
        if (isSummary) {
          const [drivers, settings] = await Promise.all([
            prisma.driver.findMany({
              select: {
                id: true,
                employeeId: true,
                firstName: true,
                lastName: true,
                phone: true,
                status: true,
                annualLeaveAllowance: true,
                usePlatformLeaveAllowance: true,
                monthlyAllowance: true,
                primaryVehicle: {
                  select: {
                    id: true,
                    fleetNumber: true,
                    make: true,
                    model: true,
                    licensePlate: true,
                  },
                },
                leaves: {
                  where: {
                    status: 'APPROVED',
                    startDate: { lte: now },
                    endDate: { gte: now },
                  },
                  select: {
                    id: true,
                    startDate: true,
                    endDate: true,
                    status: true,
                  },
                },
              },
              orderBy: { createdAt: 'desc' },
            }),
            getPlatformSettings(),
          ]);

          return drivers.map((driver) => ({
            ...driver,
            effectiveAnnualLeaveAllowance: driver.usePlatformLeaveAllowance
              ? settings.defaultAnnualLeaveDays
              : (driver.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays),
            effectiveMonthlyAllowance: driver.monthlyAllowance ?? settings.defaultMonthlyAllowance,
            currentLeaves: driver.leaves,
            status: effectiveDriverStatus(driver.status, driver.leaves.length > 0),
          }));
        }

        const [drivers, settings] = await Promise.all([prisma.driver.findMany({
          include: {
            orders: {
              orderBy: { createdAt: 'desc' },
              take: 10,
              include: {
                vehicle: true,
                customer: { select: { companyName: true } },
                locations: { orderBy: { sequence: 'asc' }, select: { type: true, scheduledDate: true, city: true, address: true } },
              },
            },
            leaves: {
              where: { status: 'APPROVED' },
            },
            documents: {
              orderBy: { createdAt: 'desc' },
            },
            _count: {
              select: { leaves: { where: { status: 'PENDING' } } },
            },
          },
          orderBy: { createdAt: 'desc' },
        }), getPlatformSettings()]);
        return drivers.map((driver) => {
          const checklist = buildDriverDocumentChecklist(driver, driver.documents);
          return {
            ...driver,
            effectiveAnnualLeaveAllowance: driver.usePlatformLeaveAllowance ? settings.defaultAnnualLeaveDays : (driver.annualLeaveAllowance ?? settings.defaultAnnualLeaveDays),
            effectiveMonthlyAllowance: driver.monthlyAllowance ?? settings.defaultMonthlyAllowance,
            currentLeaves: driver.leaves.filter((leave) =>
              leave.status === 'APPROVED' && leave.startDate <= now && leave.endDate >= now
            ),
            status: effectiveDriverStatus(driver.status, isCurrentlyOnLeave(driver.leaves, now)),
            documentAttachmentUrls: buildDocumentAttachmentMapFromStored(driver, driver.documents),
            documentSummary: summarizeDriverDocumentChecklist(checklist),
          };
        });
      }
    );
  } catch (error) {
    console.error('Failed to fetch drivers:', error);
    return NextResponse.json({ error: 'Failed to fetch drivers' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const authError = await authenticate(request);
  if (authError) return authError;

  try {
    const body = await request.json();
    const employeeId = await generateEmployeeId();
    const annualLeaveAllowance = body.annualLeaveAllowance === '' || body.annualLeaveAllowance === undefined
      ? null
      : Number(body.annualLeaveAllowance);
    if (annualLeaveAllowance !== null && (!Number.isInteger(annualLeaveAllowance) || annualLeaveAllowance < 0)) {
      return NextResponse.json({ error: 'Annual leave allowance must be a whole number of zero or more days.' }, { status: 400 });
    }
    const monthlyAllowance = body.monthlyAllowance === '' || body.monthlyAllowance === undefined ? null : Number(body.monthlyAllowance);
    if (monthlyAllowance !== null && (!Number.isFinite(monthlyAllowance) || monthlyAllowance < 0)) {
      return NextResponse.json({ error: 'Monthly allowance must be a non-negative number.' }, { status: 400 });
    }
    const usePlatformLeaveAllowance = body.usePlatformLeaveAllowance !== false;
    if (body.contractStartDate && body.contractEndDate && new Date(body.contractEndDate) < new Date(body.contractStartDate)) {
      return NextResponse.json({ error: 'Contract end date must be on or after the contract start date.' }, { status: 400 });
    }

    const driver = await prisma.driver.create({
      data: {
        employeeId,

        // Personal
        firstName: body.firstName,
        lastName: body.lastName,
        dateOfBirth: new Date(body.dateOfBirth),
        gender: body.gender || null,
        bloodGroup: body.bloodGroup || null,
        nationality: body.nationality || null,
        profilePhotoUrl: body.profilePhotoUrl || null,

        // Saudi ID & Residency
        residencyType: body.residencyType || 'IQAMA_HOLDER',
        iqamaNumber: body.iqamaNumber || null,
        iqamaExpiryDate: body.iqamaExpiryDate ? new Date(body.iqamaExpiryDate) : null,
        nationalIdNumber: body.nationalIdNumber || null,
        sponsorName: body.sponsorName || null,
        borderNumber: body.borderNumber || null,

        // Passport
        passportNumber: body.passportNumber || null,
        passportIssuingCountry: body.passportIssuingCountry || null,
        passportIssueDate: body.passportIssueDate ? new Date(body.passportIssueDate) : null,
        passportExpiryDate: body.passportExpiryDate ? new Date(body.passportExpiryDate) : null,
        visaType: body.visaType || null,
        visaExpiryDate: body.visaExpiryDate ? new Date(body.visaExpiryDate) : null,

        // Contact
        phone: body.phone,
        alternatePhone: body.alternatePhone || null,
        email: body.email || null,
        currentAddress: body.currentAddress,
        permanentAddress: body.permanentAddress || null,
        city: body.city || null,
        region: body.region || null,
        postalCode: body.postalCode || null,

        // Emergency
        emergencyContactName: body.emergencyContactName,
        emergencyContactPhone: body.emergencyContactPhone,
        emergencyContactRelation: body.emergencyContactRelation,

        // Employment
        dateOfJoining: new Date(body.dateOfJoining),
        employmentType: body.employmentType || 'FULL_TIME',
        status: body.status || 'ACTIVE',
        department: body.department || null,
        salary: body.salary ? parseFloat(body.salary) : null,
        bankName: body.bankName || null,
        ibanNumber: body.ibanNumber || null,
        gosiNumber: body.gosiNumber || null,
        contractStartDate: body.contractStartDate ? new Date(body.contractStartDate) : null,
        contractEndDate: body.contractEndDate ? new Date(body.contractEndDate) : null,
        contractNumber: body.contractNumber || null,
        noticePeriodDays: body.noticePeriodDays ? parseInt(body.noticePeriodDays, 10) : null,
        terminationDate: body.terminationDate ? new Date(body.terminationDate) : null,
        terminationReason: body.terminationReason || null,
        annualLeaveAllowance,
        usePlatformLeaveAllowance,
        monthlyAllowance,
        notes: body.notes || null,

        // License
        licenseNumber: body.licenseNumber,
        licenseType: body.licenseType || 'HEAVY_EQUIPMENT',
        licenseIssuingAuthority: body.licenseIssuingAuthority || null,
        licenseIssueDate: new Date(body.licenseIssueDate),
        licenseExpiryDate: new Date(body.licenseExpiryDate),
        hazmatCertified: body.hazmatCertified || false,
        defensiveDrivingCert: body.defensiveDrivingCert || false,

        // Transport Authority
        waselRegistrationNumber: body.waselRegistrationNumber || null,
        tgaCardNumber: body.tgaCardNumber || null,
        tgaCardExpiry: body.tgaCardExpiry ? new Date(body.tgaCardExpiry) : null,

        // Medical
        medicalCertificateUrl: body.medicalCertificateUrl || null,
        medicalCertExpiry: body.medicalCertExpiry ? new Date(body.medicalCertExpiry) : null,
        medicalFitness: body.medicalFitness || 'PENDING',
        knownMedicalConditions: body.knownMedicalConditions || null,
        drugTestDate: body.drugTestDate ? new Date(body.drugTestDate) : null,
        drugTestResult: body.drugTestResult || 'PENDING',

        // Compliance
        backgroundCheckStatus: body.backgroundCheckStatus || 'PENDING',
        backgroundCheckDate: body.backgroundCheckDate ? new Date(body.backgroundCheckDate) : null,
        saudiPoliceCheck: body.saudiPoliceCheck || 'PENDING',
        saudiPoliceCheckDate: body.saudiPoliceCheckDate ? new Date(body.saudiPoliceCheckDate) : null,
        homeCountryClearance: body.homeCountryClearance || 'PENDING',
        homeCountryClearanceDate: body.homeCountryClearanceDate ? new Date(body.homeCountryClearanceDate) : null,
        saherViolations: body.saherViolations ? parseInt(body.saherViolations, 10) : 0,
      },
    });

    await syncDriverFormDocumentAttachments(driver.id, driver, body.documentUrls);

    invalidateApiCacheTags([CACHE_TAG_DRIVERS, CACHE_TAG_DRIVER_ALL, buildDriverCacheTag(driver.id), CACHE_TAG_STATS]);
    return NextResponse.json(driver, { status: 201 });
  } catch (error: any) {
    console.error('Failed to create driver:', error);
    if (error?.code === 'P2002') {
      const field = error.meta?.target?.[0] || 'field';
      return NextResponse.json({ error: `Duplicate value for ${field}.` }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create driver' }, { status: 500 });
  }
}
