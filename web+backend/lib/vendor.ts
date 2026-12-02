import { PaymentTerms, VendorStatus } from '@prisma/client';

export type ComplianceStatus = 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'MISSING_LICENSE';

export type VendorComplianceInput = {
  crExpiryDate?: Date | string | null;
  transportLicenseExpiry?: Date | string | null;
};

export type VendorComplianceResult = {
  status: ComplianceStatus;
  daysUntilCrExpiry: number | null;
  daysUntilTransportLicenseExpiry: number | null;
  hasExpiredDocuments: boolean;
  hasExpiringSoonDocuments: boolean;
};

export type NormalizedVendorData = {
  name: string;
  nameAr: string | null;
  tradeName: string | null;
  status: VendorStatus;
  rating: number | null;
  crNumber: string | null;
  crExpiryDate: Date | null;
  transportLicenseNumber: string | null;
  transportLicenseExpiry: Date | null;
  vatNumber: string | null;
  vatTreatment: string | null;
  nationalAddress: string | null;
  contactPerson: string;
  contactTitle: string | null;
  phone: string;
  alternatePhone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string;
  fleetSize: number;
  vehicleTypesOffered: string | null;
  serviceRegions: string | null;
  paymentTerms: PaymentTerms;
  currency: string;
  bankName: string | null;
  ibanNumber: string | null;
  beneficiaryName: string | null;
  contractStartDate: Date | null;
  contractEndDate: Date | null;
  notes: string | null;
};

const EXPIRING_SOON_THRESHOLD_DAYS = 30;
const MILLISECONDS_PER_DAY = 1000 * 60 * 60 * 24;

export function generateVendorCode(lastCode?: string | null): string {
  if (!lastCode || !lastCode.trim()) {
    return 'VND-001';
  }

  const numericPortion = parseInt(lastCode.replace(/^VND-/, ''), 10);
  if (Number.isNaN(numericPortion)) {
    return 'VND-001';
  }

  const nextNumber = numericPortion + 1;
  const paddedNumber = nextNumber < 1000 ? String(nextNumber).padStart(3, '0') : String(nextNumber);
  return `VND-${paddedNumber}`;
}

export function calculateDaysUntilDate(
  targetDate: Date | string | null | undefined,
  referenceDate: Date = new Date()
): number | null {
  if (!targetDate) {
    return null;
  }

  const parsedDate = typeof targetDate === 'string' ? new Date(targetDate) : targetDate;
  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  const differenceMilliseconds = parsedDate.getTime() - referenceDate.getTime();
  return Math.ceil(differenceMilliseconds / MILLISECONDS_PER_DAY);
}

export function calculateTransportCompliance(
  input: VendorComplianceInput,
  referenceDate: Date = new Date()
): VendorComplianceResult {
  const daysUntilCrExpiry = calculateDaysUntilDate(input.crExpiryDate, referenceDate);
  const daysUntilTransportLicenseExpiry = calculateDaysUntilDate(input.transportLicenseExpiry, referenceDate);

  if (daysUntilCrExpiry === null && daysUntilTransportLicenseExpiry === null) {
    return {
      status: 'MISSING_LICENSE',
      daysUntilCrExpiry: null,
      daysUntilTransportLicenseExpiry: null,
      hasExpiredDocuments: false,
      hasExpiringSoonDocuments: false,
    };
  }

  const isCrExpired = daysUntilCrExpiry !== null && daysUntilCrExpiry < 0;
  const isTransportLicenseExpired = daysUntilTransportLicenseExpiry !== null && daysUntilTransportLicenseExpiry < 0;
  const hasExpiredDocuments = isCrExpired || isTransportLicenseExpired;

  if (hasExpiredDocuments) {
    return {
      status: 'EXPIRED',
      daysUntilCrExpiry,
      daysUntilTransportLicenseExpiry,
      hasExpiredDocuments: true,
      hasExpiringSoonDocuments: false,
    };
  }

  const isCrExpiringSoon = daysUntilCrExpiry !== null && daysUntilCrExpiry <= EXPIRING_SOON_THRESHOLD_DAYS;
  const isTransportLicenseExpiringSoon =
    daysUntilTransportLicenseExpiry !== null && daysUntilTransportLicenseExpiry <= EXPIRING_SOON_THRESHOLD_DAYS;
  const hasExpiringSoonDocuments = isCrExpiringSoon || isTransportLicenseExpiringSoon;

  if (hasExpiringSoonDocuments) {
    return {
      status: 'EXPIRING_SOON',
      daysUntilCrExpiry,
      daysUntilTransportLicenseExpiry,
      hasExpiredDocuments: false,
      hasExpiringSoonDocuments: true,
    };
  }

  return {
    status: 'VALID',
    daysUntilCrExpiry,
    daysUntilTransportLicenseExpiry,
    hasExpiredDocuments: false,
    hasExpiringSoonDocuments: false,
  };
}

export function validateSaudiCrNumber(crNumber: string): boolean {
  const sanitized = crNumber.trim();
  const tenDigitsRegex = /^\d{10}$/;
  return tenDigitsRegex.test(sanitized);
}

export function validateZatcaVatNumber(vatNumber: string): boolean {
  const sanitized = vatNumber.trim();
  const fifteenDigitsRegex = /^\d{15}$/;
  return fifteenDigitsRegex.test(sanitized);
}

export function validateSaudiIban(iban: string): boolean {
  const sanitized = iban.replace(/\s+/g, '').toUpperCase();
  const saudiIbanRegex = /^SA\d{22}$/;
  return saudiIbanRegex.test(sanitized);
}

export function validateTransportLicenseNumber(licenseNumber: string): boolean {
  const sanitized = licenseNumber.trim();
  return sanitized.length >= 3 && sanitized.length <= 30;
}

function parseOptionalString(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const stringValue = String(value).trim();
  return stringValue.length > 0 ? stringValue : null;
}

function parseOptionalDate(value: unknown): Date | null {
  if (!value) {
    return null;
  }
  const parsedDate = new Date(String(value));
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

function parsePaymentTerms(value: unknown): PaymentTerms {
  if (!value) {
    return PaymentTerms.NET_30;
  }
  const normalizedValue = String(value).toUpperCase().replace(/[\s-]+/g, '_');
  const validTerms = Object.values(PaymentTerms);
  const matchedTerm = validTerms.find((term) => term === normalizedValue);
  return matchedTerm ?? PaymentTerms.NET_30;
}

function parseVendorStatus(value: unknown): VendorStatus {
  if (!value) {
    return VendorStatus.ACTIVE;
  }
  const normalizedValue = String(value).toUpperCase();
  const validStatuses = Object.values(VendorStatus);
  const matchedStatus = validStatuses.find((status) => status === normalizedValue);
  return matchedStatus ?? VendorStatus.ACTIVE;
}

function parseOptionalNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const parsedNumber = parseFloat(String(value).replace(/,/g, ''));
  return Number.isNaN(parsedNumber) ? null : parsedNumber;
}

export function normalizeVendorInput(rawInput: Record<string, unknown>): NormalizedVendorData {
  const name = parseOptionalString(rawInput.name) ?? '';
  const contactPerson = parseOptionalString(rawInput.contactPerson) ?? '';
  const phone = parseOptionalString(rawInput.phone) ?? '';

  const parsedFleetSize = parseOptionalNumber(rawInput.fleetSize);
  const fleetSize = parsedFleetSize !== null && parsedFleetSize >= 0 ? Math.floor(parsedFleetSize) : 0;

  const parsedRating = parseOptionalNumber(rawInput.rating);
  const rating = parsedRating !== null ? Math.min(Math.max(parsedRating, 1.0), 5.0) : 5.0;

  return {
    name,
    nameAr: parseOptionalString(rawInput.nameAr),
    tradeName: parseOptionalString(rawInput.tradeName),
    status: parseVendorStatus(rawInput.status),
    rating,
    crNumber: parseOptionalString(rawInput.crNumber),
    crExpiryDate: parseOptionalDate(rawInput.crExpiryDate),
    transportLicenseNumber: parseOptionalString(rawInput.transportLicenseNumber),
    transportLicenseExpiry: parseOptionalDate(rawInput.transportLicenseExpiry),
    vatNumber: parseOptionalString(rawInput.vatNumber),
    vatTreatment: parseOptionalString(rawInput.vatTreatment),
    nationalAddress: parseOptionalString(rawInput.nationalAddress),
    contactPerson,
    contactTitle: parseOptionalString(rawInput.contactTitle),
    phone,
    alternatePhone: parseOptionalString(rawInput.alternatePhone),
    whatsapp: parseOptionalString(rawInput.whatsapp),
    email: parseOptionalString(rawInput.email),
    website: parseOptionalString(rawInput.website),
    address: parseOptionalString(rawInput.address),
    city: parseOptionalString(rawInput.city),
    region: parseOptionalString(rawInput.region),
    postalCode: parseOptionalString(rawInput.postalCode),
    country: parseOptionalString(rawInput.country) ?? 'SA',
    fleetSize,
    vehicleTypesOffered: parseOptionalString(rawInput.vehicleTypesOffered),
    serviceRegions: parseOptionalString(rawInput.serviceRegions),
    paymentTerms: parsePaymentTerms(rawInput.paymentTerms),
    currency: parseOptionalString(rawInput.currency) ?? 'SAR',
    bankName: parseOptionalString(rawInput.bankName),
    ibanNumber: parseOptionalString(rawInput.ibanNumber),
    beneficiaryName: parseOptionalString(rawInput.beneficiaryName),
    contractStartDate: parseOptionalDate(rawInput.contractStartDate),
    contractEndDate: parseOptionalDate(rawInput.contractEndDate),
    notes: parseOptionalString(rawInput.notes),
  };
}
