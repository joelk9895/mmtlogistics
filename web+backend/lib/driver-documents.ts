import type { StorageFolder } from './storage';

export const DRIVER_DOCUMENT_TYPES = [
  'IQAMA',
  'NATIONAL_ID',
  'BORDER_PERMIT',
  'PASSPORT',
  'VISA',
  'EMPLOYMENT_CONTRACT',
  'GOSI_CERTIFICATE',
  'DRIVING_LICENSE',
  'HAZMAT_CERTIFICATE',
  'DEFENSIVE_DRIVING_CERT',
  'WASEL_REGISTRATION',
  'TGA_CARD',
  'MEDICAL_CERTIFICATE',
  'DRUG_TEST',
  'BACKGROUND_CHECK',
  'SAUDI_POLICE_CLEARANCE',
  'HOME_COUNTRY_CLEARANCE',
  'OTHER',
] as const;

export type DriverDocumentType = (typeof DRIVER_DOCUMENT_TYPES)[number];

export const VEHICLE_DOCUMENT_TYPES = [
  'ISTIMARA',
  'INSURANCE_POLICY',
  'TGA_OPERATION_CARD',
  'MVPI_CERTIFICATE',
  'WASEL_CERTIFICATE',
  'CUSTOMS_CLEARANCE',
  'WEIGHT_CERTIFICATE',
  'HAZMAT_PERMIT',
  'ROUTE_PERMIT',
  'SPEED_LIMITER_CERT',
  'OTHER',
] as const;

export type VehicleDocumentType = (typeof VEHICLE_DOCUMENT_TYPES)[number];

export type DriverDocumentSection =
  | 'Residency & Passport'
  | 'Employment'
  | 'License & TGA'
  | 'Medical'
  | 'Compliance';

export interface DriverDocumentDefinition {
  docType: DriverDocumentType;
  label: string;
  section: DriverDocumentSection;
  storageFolder: Extract<StorageFolder, 'drivers/documents' | 'drivers/medical'>;
}

export const DRIVER_DOCUMENT_CATALOG: readonly DriverDocumentDefinition[] = [
  {
    docType: 'IQAMA',
    label: 'Iqama / Resident ID',
    section: 'Residency & Passport',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'NATIONAL_ID',
    label: 'Saudi National ID',
    section: 'Residency & Passport',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'BORDER_PERMIT',
    label: 'Border Entry Document',
    section: 'Residency & Passport',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'PASSPORT',
    label: 'Passport Copy',
    section: 'Residency & Passport',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'VISA',
    label: 'Visa Document',
    section: 'Residency & Passport',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'EMPLOYMENT_CONTRACT',
    label: 'Employment Contract',
    section: 'Employment',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'GOSI_CERTIFICATE',
    label: 'GOSI Social Insurance Certificate',
    section: 'Employment',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'DRIVING_LICENSE',
    label: 'Saudi Driving License (Muroor)',
    section: 'License & TGA',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'HAZMAT_CERTIFICATE',
    label: 'Hazmat Certificate',
    section: 'License & TGA',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'DEFENSIVE_DRIVING_CERT',
    label: 'Defensive Driving Certificate',
    section: 'License & TGA',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'WASEL_REGISTRATION',
    label: 'WASEL Registration Certificate',
    section: 'License & TGA',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'TGA_CARD',
    label: 'TGA Operating Card (Naql)',
    section: 'License & TGA',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'MEDICAL_CERTIFICATE',
    label: 'Medical Fitness Certificate',
    section: 'Medical',
    storageFolder: 'drivers/medical',
  },
  {
    docType: 'DRUG_TEST',
    label: 'Drug & Substance Test Report',
    section: 'Medical',
    storageFolder: 'drivers/medical',
  },
  {
    docType: 'BACKGROUND_CHECK',
    label: 'Background Verification Report',
    section: 'Compliance',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'SAUDI_POLICE_CLEARANCE',
    label: 'Saudi Police Clearance',
    section: 'Compliance',
    storageFolder: 'drivers/documents',
  },
  {
    docType: 'HOME_COUNTRY_CLEARANCE',
    label: 'Home Country Police Clearance',
    section: 'Compliance',
    storageFolder: 'drivers/documents',
  },
];

export interface DriverProfileDocumentSource {
  iqamaNumber?: string | null;
  iqamaExpiryDate?: Date | string | null;
  nationalIdNumber?: string | null;
  borderNumber?: string | null;
  passportNumber?: string | null;
  passportIssueDate?: Date | string | null;
  passportExpiryDate?: Date | string | null;
  visaType?: string | null;
  visaExpiryDate?: Date | string | null;
  contractNumber?: string | null;
  contractStartDate?: Date | string | null;
  contractEndDate?: Date | string | null;
  gosiNumber?: string | null;
  licenseNumber?: string | null;
  licenseType?: string | null;
  licenseIssueDate?: Date | string | null;
  licenseExpiryDate?: Date | string | null;
  hazmatCertified?: boolean | null;
  defensiveDrivingCert?: boolean | null;
  waselRegistrationNumber?: string | null;
  tgaCardNumber?: string | null;
  tgaCardExpiry?: Date | string | null;
  medicalCertificateUrl?: string | null;
  medicalCertExpiry?: Date | string | null;
  medicalFitness?: string | null;
  drugTestDate?: Date | string | null;
  drugTestResult?: string | null;
  backgroundCheckStatus?: string | null;
  backgroundCheckDate?: Date | string | null;
  saudiPoliceCheck?: string | null;
  saudiPoliceCheckDate?: Date | string | null;
  homeCountryClearance?: string | null;
  homeCountryClearanceDate?: Date | string | null;
}

export interface StoredDriverDocumentRecord {
  id: string;
  docType: string;
  title: string;
  fileUrl?: string | null;
  referenceNo?: string | null;
  issueDate?: Date | string | null;
  expiryDate?: Date | string | null;
  notes?: string | null;
  createdAt: Date | string;
}

export type DocumentExpiryState = 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_EXPIRY';

export interface DriverDocumentChecklistItem {
  docType: DriverDocumentType;
  label: string;
  section: DriverDocumentSection;
  storageFolder: Extract<StorageFolder, 'drivers/documents' | 'drivers/medical'>;
  storedDocumentId: string | null;
  fileUrl: string | null;
  hasFile: boolean;
  referenceNo: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  notes: string | null;
  expiryStatus: DocumentExpiryState;
  uploadedAt: string | null;
}

export interface DriverDocumentChecklistSummary {
  totalCount: number;
  uploadedCount: number;
  missingCount: number;
  expiringSoonCount: number;
  expiredCount: number;
}

export interface ValidatedDriverDocumentInput {
  docType: DriverDocumentType;
  title: string;
  fileUrl: string | null;
  referenceNo: string | null;
  issueDate: Date | null;
  expiryDate: Date | null;
  notes: string | null;
  forVehicle: boolean;
  replaceExistingType: boolean;
}

export interface DriverDocumentAttachmentEntry {
  docType: DriverDocumentType;
  fileUrl: string | null;
}

const EXPIRING_SOON_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MEDICAL_DOC_TYPES = new Set<DriverDocumentType>(['MEDICAL_CERTIFICATE', 'DRUG_TEST']);

export function isValidDriverDocumentType(value: unknown): value is DriverDocumentType {
  return typeof value === 'string' && DRIVER_DOCUMENT_TYPES.includes(value as DriverDocumentType);
}

export function isValidVehicleDocumentType(value: unknown): value is VehicleDocumentType {
  return typeof value === 'string' && VEHICLE_DOCUMENT_TYPES.includes(value as VehicleDocumentType);
}

export function getDriverDocumentDefinition(docType: DriverDocumentType): DriverDocumentDefinition | null {
  return DRIVER_DOCUMENT_CATALOG.find((definition) => definition.docType === docType) ?? null;
}

export function getStorageFolderForDriverDocType(
  docType: DriverDocumentType
): Extract<StorageFolder, 'drivers/documents' | 'drivers/medical'> {
  return MEDICAL_DOC_TYPES.has(docType) ? 'drivers/medical' : 'drivers/documents';
}

function toIsoDateString(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

function parseOptionalDate(value: unknown): { ok: true; date: Date | null } | { ok: false } {
  if (value === undefined || value === null || value === '') {
    return { ok: true, date: null };
  }
  if (typeof value !== 'string' && !(value instanceof Date)) {
    return { ok: false };
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false };
  }
  return { ok: true, date: parsed };
}

function normalizeOptionalText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, maxLength);
}

export function computeDocumentExpiryStatus(
  expiryDate: string | null,
  now = new Date()
): DocumentExpiryState {
  if (!expiryDate) {
    return 'NO_EXPIRY';
  }
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) {
    return 'NO_EXPIRY';
  }
  const differenceMs = parsed.getTime() - now.getTime();
  if (differenceMs < 0) {
    return 'EXPIRED';
  }
  if (differenceMs <= EXPIRING_SOON_WINDOW_MS) {
    return 'EXPIRING_SOON';
  }
  return 'VALID';
}

export function resolveDriverProfileDefaultsForDocType(
  driver: DriverProfileDocumentSource,
  docType: DriverDocumentType
): {
  fileUrl: string | null;
  referenceNo: string | null;
  issueDate: string | null;
  expiryDate: string | null;
} {
  switch (docType) {
    case 'IQAMA':
      return {
        fileUrl: null,
        referenceNo: driver.iqamaNumber ?? null,
        issueDate: null,
        expiryDate: toIsoDateString(driver.iqamaExpiryDate),
      };
    case 'NATIONAL_ID':
      return {
        fileUrl: null,
        referenceNo: driver.nationalIdNumber ?? null,
        issueDate: null,
        expiryDate: null,
      };
    case 'BORDER_PERMIT':
      return {
        fileUrl: null,
        referenceNo: driver.borderNumber ?? null,
        issueDate: null,
        expiryDate: null,
      };
    case 'PASSPORT':
      return {
        fileUrl: null,
        referenceNo: driver.passportNumber ?? null,
        issueDate: toIsoDateString(driver.passportIssueDate),
        expiryDate: toIsoDateString(driver.passportExpiryDate),
      };
    case 'VISA':
      return {
        fileUrl: null,
        referenceNo: driver.visaType ? driver.visaType.replace(/_/g, ' ') : null,
        issueDate: null,
        expiryDate: toIsoDateString(driver.visaExpiryDate),
      };
    case 'EMPLOYMENT_CONTRACT':
      return {
        fileUrl: null,
        referenceNo: driver.contractNumber ?? null,
        issueDate: toIsoDateString(driver.contractStartDate),
        expiryDate: toIsoDateString(driver.contractEndDate),
      };
    case 'GOSI_CERTIFICATE':
      return {
        fileUrl: null,
        referenceNo: driver.gosiNumber ?? null,
        issueDate: null,
        expiryDate: null,
      };
    case 'DRIVING_LICENSE':
      return {
        fileUrl: null,
        referenceNo: driver.licenseNumber ?? null,
        issueDate: toIsoDateString(driver.licenseIssueDate),
        expiryDate: toIsoDateString(driver.licenseExpiryDate),
      };
    case 'HAZMAT_CERTIFICATE':
      return {
        fileUrl: null,
        referenceNo: driver.hazmatCertified ? 'Certified' : null,
        issueDate: null,
        expiryDate: null,
      };
    case 'DEFENSIVE_DRIVING_CERT':
      return {
        fileUrl: null,
        referenceNo: driver.defensiveDrivingCert ? 'Certified' : null,
        issueDate: null,
        expiryDate: null,
      };
    case 'WASEL_REGISTRATION':
      return {
        fileUrl: null,
        referenceNo: driver.waselRegistrationNumber ?? null,
        issueDate: null,
        expiryDate: null,
      };
    case 'TGA_CARD':
      return {
        fileUrl: null,
        referenceNo: driver.tgaCardNumber ?? null,
        issueDate: null,
        expiryDate: toIsoDateString(driver.tgaCardExpiry),
      };
    case 'MEDICAL_CERTIFICATE':
      return {
        fileUrl: driver.medicalCertificateUrl ?? null,
        referenceNo: driver.medicalFitness ?? null,
        issueDate: null,
        expiryDate: toIsoDateString(driver.medicalCertExpiry),
      };
    case 'DRUG_TEST':
      return {
        fileUrl: null,
        referenceNo: driver.drugTestResult ?? null,
        issueDate: toIsoDateString(driver.drugTestDate),
        expiryDate: null,
      };
    case 'BACKGROUND_CHECK':
      return {
        fileUrl: null,
        referenceNo: driver.backgroundCheckStatus ?? null,
        issueDate: toIsoDateString(driver.backgroundCheckDate),
        expiryDate: null,
      };
    case 'SAUDI_POLICE_CLEARANCE':
      return {
        fileUrl: null,
        referenceNo: driver.saudiPoliceCheck ?? null,
        issueDate: toIsoDateString(driver.saudiPoliceCheckDate),
        expiryDate: null,
      };
    case 'HOME_COUNTRY_CLEARANCE':
      return {
        fileUrl: null,
        referenceNo: driver.homeCountryClearance ?? null,
        issueDate: toIsoDateString(driver.homeCountryClearanceDate),
        expiryDate: null,
      };
    default:
      return {
        fileUrl: null,
        referenceNo: null,
        issueDate: null,
        expiryDate: null,
      };
  }
}

export function findLatestStoredDocumentByType(
  storedDocuments: readonly StoredDriverDocumentRecord[],
  docType: DriverDocumentType
): StoredDriverDocumentRecord | null {
  let latestMatch: StoredDriverDocumentRecord | null = null;
  let latestTimestamp = -Infinity;

  for (const record of storedDocuments) {
    if (record.docType !== docType) {
      continue;
    }
    const createdTime = new Date(record.createdAt).getTime();
    const numericTime = Number.isNaN(createdTime) ? 0 : createdTime;
    if (!latestMatch || numericTime >= latestTimestamp) {
      latestMatch = record;
      latestTimestamp = numericTime;
    }
  }

  return latestMatch;
}

export function buildDriverDocumentChecklist(
  driver: DriverProfileDocumentSource,
  storedDocuments: readonly StoredDriverDocumentRecord[],
  now = new Date()
): DriverDocumentChecklistItem[] {
  return DRIVER_DOCUMENT_CATALOG.map((definition) => {
    const profileDefaults = resolveDriverProfileDefaultsForDocType(driver, definition.docType);
    const storedRecord = findLatestStoredDocumentByType(storedDocuments, definition.docType);

    const fileUrl = normalizeOptionalText(storedRecord?.fileUrl, 2048) ?? normalizeOptionalText(profileDefaults.fileUrl, 2048);
    const referenceNo = normalizeOptionalText(storedRecord?.referenceNo, 256) ?? normalizeOptionalText(profileDefaults.referenceNo, 256);
    const issueDate = toIsoDateString(storedRecord?.issueDate) ?? profileDefaults.issueDate;
    const expiryDate = toIsoDateString(storedRecord?.expiryDate) ?? profileDefaults.expiryDate;

    return {
      docType: definition.docType,
      label: definition.label,
      section: definition.section,
      storageFolder: definition.storageFolder,
      storedDocumentId: storedRecord?.id ?? null,
      fileUrl,
      hasFile: Boolean(fileUrl),
      referenceNo,
      issueDate,
      expiryDate,
      notes: normalizeOptionalText(storedRecord?.notes, 1000),
      expiryStatus: computeDocumentExpiryStatus(expiryDate, now),
      uploadedAt: storedRecord ? toIsoDateString(storedRecord.createdAt) : null,
    };
  });
}

export function summarizeDriverDocumentChecklist(
  checklist: readonly DriverDocumentChecklistItem[]
): DriverDocumentChecklistSummary {
  let uploadedCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;

  for (const item of checklist) {
    if (item.hasFile) {
      uploadedCount += 1;
    }
    if (item.expiryStatus === 'EXPIRING_SOON') {
      expiringSoonCount += 1;
    } else if (item.expiryStatus === 'EXPIRED') {
      expiredCount += 1;
    }
  }

  return {
    totalCount: checklist.length,
    uploadedCount,
    missingCount: checklist.length - uploadedCount,
    expiringSoonCount,
    expiredCount,
  };
}

export function parseDriverDocumentInput(
  payload: unknown
): { ok: true; value: ValidatedDriverDocumentInput } | { ok: false; error: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Document payload must be an object' };
  }

  const record = payload as Record<string, unknown>;
  const rawDocType = record.docType ?? record.documentType;
  const docType: DriverDocumentType =
    rawDocType === undefined || rawDocType === null || rawDocType === ''
      ? 'OTHER'
      : isValidDriverDocumentType(rawDocType)
        ? rawDocType
        : 'OTHER';

  if (
    !record.forVehicle &&
    rawDocType !== undefined &&
    rawDocType !== null &&
    rawDocType !== '' &&
    !isValidDriverDocumentType(rawDocType)
  ) {
    return { ok: false, error: 'Unsupported driver document type' };
  }

  const definition = getDriverDocumentDefinition(docType);
  const explicitTitle = normalizeOptionalText(record.title, 200);
  const title = explicitTitle || definition?.label || null;
  if (!title) {
    return { ok: false, error: 'Document title is required' };
  }

  const fileUrl = normalizeOptionalText(record.fileUrl, 2048);
  const referenceNo = normalizeOptionalText(record.referenceNo, 256);
  const notes = normalizeOptionalText(record.notes, 1000);

  const parsedIssueDate = parseOptionalDate(record.issueDate);
  if (!parsedIssueDate.ok) {
    return { ok: false, error: 'Issue date must be a valid date' };
  }

  const parsedExpiryDate = parseOptionalDate(record.expiryDate);
  if (!parsedExpiryDate.ok) {
    return { ok: false, error: 'Expiry date must be a valid date' };
  }

  return {
    ok: true,
    value: {
      docType,
      title,
      fileUrl,
      referenceNo,
      issueDate: parsedIssueDate.date,
      expiryDate: parsedExpiryDate.date,
      notes,
      forVehicle: Boolean(record.forVehicle),
      replaceExistingType: Boolean(record.replaceExistingType),
    },
  };
}

export function parseUploadedDocumentAttachments(
  rawDocuments: unknown
): DriverDocumentAttachmentEntry[] {
  if (!rawDocuments || typeof rawDocuments !== 'object' || Array.isArray(rawDocuments)) {
    return [];
  }

  const entries: DriverDocumentAttachmentEntry[] = [];
  for (const [key, rawUrl] of Object.entries(rawDocuments as Record<string, unknown>)) {
    if (!isValidDriverDocumentType(key) || key === 'OTHER') {
      continue;
    }
    const normalizedUrl = normalizeOptionalText(rawUrl, 2048);
    entries.push({
      docType: key,
      fileUrl: normalizedUrl,
    });
  }

  return entries;
}

export function buildDocumentAttachmentMapFromStored(
  driver: DriverProfileDocumentSource,
  storedDocuments: readonly StoredDriverDocumentRecord[]
): Record<string, string> {
  const attachmentMap: Record<string, string> = {};
  const checklist = buildDriverDocumentChecklist(driver, storedDocuments);

  for (const item of checklist) {
    if (item.fileUrl) {
      attachmentMap[item.docType] = item.fileUrl;
    }
  }

  return attachmentMap;
}

export function buildIdentityOverviewWithDocumentUrls(
  driver: DriverProfileDocumentSource,
  storedDocuments: readonly StoredDriverDocumentRecord[]
) {
  const attachmentMap = buildDocumentAttachmentMapFromStored(driver, storedDocuments);

  return {
    iqamaNumber: driver.iqamaNumber ?? null,
    iqamaExpiryDate: driver.iqamaExpiryDate ?? null,
    nationalIdNumber: driver.nationalIdNumber ?? null,
    borderNumber: driver.borderNumber ?? null,
    passportNumber: driver.passportNumber ?? null,
    passportExpiryDate: driver.passportExpiryDate ?? null,
    visaType: driver.visaType ?? null,
    visaExpiryDate: driver.visaExpiryDate ?? null,
    contractNumber: driver.contractNumber ?? null,
    contractEndDate: driver.contractEndDate ?? null,
    licenseNumber: driver.licenseNumber ?? null,
    licenseType: driver.licenseType ?? null,
    licenseExpiryDate: driver.licenseExpiryDate ?? null,
    hazmatCertified: Boolean(driver.hazmatCertified),
    defensiveDrivingCert: Boolean(driver.defensiveDrivingCert),
    waselRegistrationNumber: driver.waselRegistrationNumber ?? null,
    tgaCardNumber: driver.tgaCardNumber ?? null,
    tgaCardExpiry: driver.tgaCardExpiry ?? null,
    medicalCertExpiry: driver.medicalCertExpiry ?? null,
    medicalCertificateUrl: attachmentMap.MEDICAL_CERTIFICATE ?? driver.medicalCertificateUrl ?? null,
    medicalFitness: driver.medicalFitness ?? null,
    drugTestDate: driver.drugTestDate ?? null,
    drugTestResult: driver.drugTestResult ?? null,
    backgroundCheckStatus: driver.backgroundCheckStatus ?? null,
    saudiPoliceCheck: driver.saudiPoliceCheck ?? null,
    homeCountryClearance: driver.homeCountryClearance ?? null,
    documentUrls: attachmentMap,
  };
}
