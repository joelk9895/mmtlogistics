export interface DriverChecklistItem {
  docType: string;
  label: string;
  section: string;
  storageFolder: string;
  storedDocumentId?: string | null;
  fileUrl?: string | null;
  hasFile: boolean;
  referenceNo?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  notes?: string | null;
  expiryStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_EXPIRY';
  uploadedAt?: string | null;
}

export interface DriverChecklistSummary {
  totalCount: number;
  uploadedCount: number;
  missingCount: number;
  expiringSoonCount: number;
  expiredCount: number;
}

export interface DriverDocTypeOption {
  docType: string;
  label: string;
}

export const DRIVER_DOC_TYPE_OPTIONS: readonly DriverDocTypeOption[] = [
  { docType: 'IQAMA', label: 'Iqama / Resident ID' },
  { docType: 'NATIONAL_ID', label: 'Saudi National ID' },
  { docType: 'BORDER_PERMIT', label: 'Border Entry' },
  { docType: 'PASSPORT', label: 'Passport' },
  { docType: 'VISA', label: 'Visa' },
  { docType: 'EMPLOYMENT_CONTRACT', label: 'Employment Contract' },
  { docType: 'GOSI_CERTIFICATE', label: 'GOSI Certificate' },
  { docType: 'DRIVING_LICENSE', label: 'Driving License' },
  { docType: 'HAZMAT_CERTIFICATE', label: 'Hazmat Cert' },
  { docType: 'DEFENSIVE_DRIVING_CERT', label: 'Defensive Driving' },
  { docType: 'WASEL_REGISTRATION', label: 'WASEL Registration' },
  { docType: 'TGA_CARD', label: 'TGA Card' },
  { docType: 'MEDICAL_CERTIFICATE', label: 'Medical Certificate' },
  { docType: 'DRUG_TEST', label: 'Drug Test Report' },
  { docType: 'BACKGROUND_CHECK', label: 'Background Check' },
  { docType: 'SAUDI_POLICE_CLEARANCE', label: 'Saudi Police Clearance' },
  { docType: 'HOME_COUNTRY_CLEARANCE', label: 'Home Police Clearance' },
  { docType: 'OTHER', label: 'Other Document' },
];

export const VEHICLE_DOC_TYPE_OPTIONS: readonly DriverDocTypeOption[] = [
  { docType: 'ISTIMARA', label: 'Istimara (Registration)' },
  { docType: 'INSURANCE_POLICY', label: 'Insurance Policy' },
  { docType: 'TGA_OPERATION_CARD', label: 'TGA Operation Card' },
  { docType: 'MVPI_CERTIFICATE', label: 'MVPI (Fahas) Certificate' },
  { docType: 'WASEL_CERTIFICATE', label: 'WASEL Certificate' },
  { docType: 'CUSTOMS_CLEARANCE', label: 'Customs Clearance' },
  { docType: 'WEIGHT_CERTIFICATE', label: 'Weight Certificate' },
  { docType: 'HAZMAT_PERMIT', label: 'HAZMAT Permit' },
  { docType: 'ROUTE_PERMIT', label: 'Route Permit' },
  { docType: 'SPEED_LIMITER_CERT', label: 'Speed Limiter Cert' },
  { docType: 'OTHER', label: 'Other Vehicle Document' },
];

const LEGACY_VEHICLE_DOC_LABELS: Record<string, string> = {
  INSURANCE: 'Insurance Policy',
  MVPI_FAHAS: 'MVPI (Fahas) Certificate',
  WEIGHT_SLIP: 'Weight Certificate',
  MUNICIPALITY_PERMIT: 'Municipality Permit',
};

const SECTION_ORDER = [
  'Residency & Passport',
  'Employment',
  'License & TGA',
  'Medical',
  'Compliance',
];

const MEDICAL_DOC_TYPES = new Set(['MEDICAL_CERTIFICATE', 'DRUG_TEST']);

export function getDriverUploadFolder(docCategory: 'driver' | 'vehicle', docType: string): string {
  if (docCategory === 'vehicle') {
    return 'vehicles/documents';
  }
  return MEDICAL_DOC_TYPES.has(docType) ? 'drivers/medical' : 'drivers/documents';
}

export function formatDriverDocTypeLabel(docType?: string | null): string {
  if (!docType) {
    return 'Document';
  }
  const matched = DRIVER_DOC_TYPE_OPTIONS.find((option) => option.docType === docType);
  if (matched) {
    return matched.label;
  }
  return docType.replace(/_/g, ' ');
}

export function formatVehicleDocTypeLabel(docType?: string | null): string {
  if (!docType) {
    return 'Vehicle Document';
  }
  const matched = VEHICLE_DOC_TYPE_OPTIONS.find((option) => option.docType === docType);
  if (matched) {
    return matched.label;
  }
  if (LEGACY_VEHICLE_DOC_LABELS[docType]) {
    return LEGACY_VEHICLE_DOC_LABELS[docType];
  }
  return docType.replace(/_/g, ' ');
}

export function findMatchingVehicleDocumentUrl(
  vehicleDocuments: ReadonlyArray<{ documentType?: string; docType?: string; fileUrl?: string | null }> | undefined,
  candidateTypes: readonly string[]
): string | null {
  if (!vehicleDocuments || vehicleDocuments.length === 0) {
    return null;
  }
  const match = vehicleDocuments.find((doc) => {
    const resolvedType = doc.documentType || doc.docType || '';
    return candidateTypes.includes(resolvedType) && Boolean(doc.fileUrl);
  });
  return match?.fileUrl || null;
}

export function groupDriverChecklistItems(
  checklist: readonly DriverChecklistItem[]
): Array<{ section: string; items: DriverChecklistItem[] }> {
  const groups: Array<{ section: string; items: DriverChecklistItem[] }> = [];

  for (const section of SECTION_ORDER) {
    const items = checklist.filter((item) => item.section === section);
    if (items.length > 0) {
      groups.push({ section, items });
    }
  }

  const remaining = checklist.filter((item) => !SECTION_ORDER.includes(item.section));
  if (remaining.length > 0) {
    groups.push({ section: 'Other', items: remaining });
  }

  return groups;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const SLASH_YEAR_FIRST_PATTERN = /^(\d{4})\/(\d{2})\/(\d{2})$/;
const SLASH_DAY_FIRST_PATTERN = /^(\d{2})[/-](\d{2})[/-](\d{4})$/;

export function parseOptionalDocumentExpiryIso(
  rawValue?: string | null
): { ok: true; isoDate: string | undefined } | { ok: false; error: string } {
  const trimmed = rawValue?.trim() || '';
  if (!trimmed) {
    return { ok: true, isoDate: undefined };
  }

  let normalizedCandidate = trimmed;
  const isoMatch = trimmed.match(ISO_DATE_PATTERN);
  const yearFirstMatch = trimmed.match(SLASH_YEAR_FIRST_PATTERN);
  const dayFirstMatch = trimmed.match(SLASH_DAY_FIRST_PATTERN);

  if (isoMatch) {
    normalizedCandidate = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T00:00:00.000Z`;
  } else if (yearFirstMatch) {
    normalizedCandidate = `${yearFirstMatch[1]}-${yearFirstMatch[2]}-${yearFirstMatch[3]}T00:00:00.000Z`;
  } else if (dayFirstMatch) {
    normalizedCandidate = `${dayFirstMatch[3]}-${dayFirstMatch[2]}-${dayFirstMatch[1]}T00:00:00.000Z`;
  }

  const parsed = new Date(normalizedCandidate);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: 'Expiry date must be in YYYY-MM-DD format.' };
  }

  return { ok: true, isoDate: parsed.toISOString() };
}

export function isPdfDocumentUri(uri?: string | null): boolean {
  if (!uri) {
    return false;
  }
  const withoutQuery = uri.split('?')[0]?.toLowerCase() || '';
  return withoutQuery.endsWith('.pdf') || uri.toLowerCase().includes('.pdf');
}
