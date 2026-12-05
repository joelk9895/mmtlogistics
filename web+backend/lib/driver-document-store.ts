import prisma from '@/lib/prisma';
import {
  getDriverDocumentDefinition,
  parseUploadedDocumentAttachments,
  resolveDriverProfileDefaultsForDocType,
  type DriverDocumentType,
  type DriverProfileDocumentSource,
} from '@/lib/driver-documents';

export interface SaveDriverDocumentParams {
  driverId: string;
  driverProfile: DriverProfileDocumentSource;
  docType: DriverDocumentType;
  title: string;
  fileUrl: string | null;
  referenceNo: string | null;
  issueDate: Date | null;
  expiryDate: Date | null;
  notes: string | null;
  replaceExistingType: boolean;
}

export async function saveDriverDocumentRecord(params: SaveDriverDocumentParams) {
  const {
    driverId,
    driverProfile,
    docType,
    title,
    fileUrl,
    referenceNo,
    issueDate,
    expiryDate,
    notes,
    replaceExistingType,
  } = params;

  const profileDefaults = resolveDriverProfileDefaultsForDocType(driverProfile, docType);
  const resolvedReferenceNo = referenceNo ?? profileDefaults.referenceNo;
  const resolvedIssueDate = issueDate ?? (profileDefaults.issueDate ? new Date(profileDefaults.issueDate) : null);
  const resolvedExpiryDate = expiryDate ?? (profileDefaults.expiryDate ? new Date(profileDefaults.expiryDate) : null);

  let savedDocument;

  if (replaceExistingType && docType !== 'OTHER') {
    const existing = await prisma.driverDocument.findFirst({
      where: { driverId, docType },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      savedDocument = await prisma.driverDocument.update({
        where: { id: existing.id },
        data: {
          title,
          fileUrl,
          referenceNo: resolvedReferenceNo,
          issueDate: resolvedIssueDate,
          expiryDate: resolvedExpiryDate,
          notes,
        },
      });
    }
  }

  if (!savedDocument) {
    savedDocument = await prisma.driverDocument.create({
      data: {
        driverId,
        docType,
        title,
        fileUrl,
        referenceNo: resolvedReferenceNo,
        issueDate: resolvedIssueDate,
        expiryDate: resolvedExpiryDate,
        notes,
      },
    });
  }

  if (docType === 'MEDICAL_CERTIFICATE' && fileUrl) {
    await prisma.driver.update({
      where: { id: driverId },
      data: { medicalCertificateUrl: fileUrl },
    });
  }

  return savedDocument;
}

export async function syncDriverFormDocumentAttachments(
  driverId: string,
  driverProfile: DriverProfileDocumentSource,
  rawDocuments: unknown
): Promise<void> {
  const entries = parseUploadedDocumentAttachments(rawDocuments);
  const hasExplicitMedical = entries.some((entry) => entry.docType === 'MEDICAL_CERTIFICATE');

  if (!hasExplicitMedical && driverProfile.medicalCertificateUrl !== undefined) {
    entries.push({
      docType: 'MEDICAL_CERTIFICATE',
      fileUrl: driverProfile.medicalCertificateUrl ?? null,
    });
  }

  for (const entry of entries) {
    if (!entry.fileUrl) {
      if (rawDocuments && typeof rawDocuments === 'object' && entry.docType in rawDocuments) {
        await prisma.driverDocument.deleteMany({
          where: { driverId, docType: entry.docType },
        });
      }
      continue;
    }

    const definition = getDriverDocumentDefinition(entry.docType);
    const title = definition?.label || entry.docType;

    await saveDriverDocumentRecord({
      driverId,
      driverProfile,
      docType: entry.docType,
      title,
      fileUrl: entry.fileUrl,
      referenceNo: null,
      issueDate: null,
      expiryDate: null,
      notes: null,
      replaceExistingType: true,
    });
  }
}
