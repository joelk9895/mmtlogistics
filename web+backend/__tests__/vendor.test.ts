import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  alias: {
    '@': webRoot,
  },
});

const {
  generateVendorCode,
  calculateDaysUntilDate,
  calculateTransportCompliance,
  validateSaudiCrNumber,
  validateZatcaVatNumber,
  validateSaudiIban,
  validateTransportLicenseNumber,
  normalizeVendorInput,
} = jiti(path.join(webRoot, 'lib/vendor.ts')) as typeof import('@/lib/vendor');

describe('lib/vendor: generateVendorCode', () => {
  it('returns VND-001 when last code is empty, null, or undefined', () => {
    assert.equal(generateVendorCode(null), 'VND-001');
    assert.equal(generateVendorCode(undefined), 'VND-001');
    assert.equal(generateVendorCode(''), 'VND-001');
    assert.equal(generateVendorCode('   '), 'VND-001');
  });

  it('increments sequential vendor code with 3-digit padding', () => {
    assert.equal(generateVendorCode('VND-001'), 'VND-002');
    assert.equal(generateVendorCode('VND-009'), 'VND-010');
    assert.equal(generateVendorCode('VND-099'), 'VND-100');
    assert.equal(generateVendorCode('VND-999'), 'VND-1000');
  });

  it('handles invalid format gracefully by defaulting to VND-001', () => {
    assert.equal(generateVendorCode('INVALID'), 'VND-001');
  });
});

describe('lib/vendor: calculateDaysUntilDate', () => {
  it('returns null for null, undefined, or unparseable date', () => {
    assert.equal(calculateDaysUntilDate(null), null);
    assert.equal(calculateDaysUntilDate('not-a-date'), null);
  });

  it('calculates positive and negative day differences accurately', () => {
    const reference = new Date(2026, 5, 10, 0, 0, 0);

    const futureDate = new Date(2026, 5, 20, 0, 0, 0);
    assert.equal(calculateDaysUntilDate(futureDate, reference), 10);

    const pastDate = new Date(2026, 5, 5, 0, 0, 0);
    assert.equal(calculateDaysUntilDate(pastDate, reference), -5);
  });
});

describe('lib/vendor: calculateTransportCompliance', () => {
  const referenceDate = new Date('2026-06-01T00:00:00Z');

  it('returns MISSING_LICENSE when neither date is provided', () => {
    const result = calculateTransportCompliance({}, referenceDate);
    assert.equal(result.status, 'MISSING_LICENSE');
    assert.equal(result.hasExpiredDocuments, false);
    assert.equal(result.hasExpiringSoonDocuments, false);
  });

  it('returns EXPIRED when either CR or transport license is past due', () => {
    const result = calculateTransportCompliance(
      {
        crExpiryDate: '2026-05-25T00:00:00Z',
        transportLicenseExpiry: '2026-12-01T00:00:00Z',
      },
      referenceDate
    );
    assert.equal(result.status, 'EXPIRED');
    assert.equal(result.hasExpiredDocuments, true);
    assert.equal(result.hasExpiringSoonDocuments, false);
  });

  it('returns EXPIRING_SOON when dates are within 30 days', () => {
    const result = calculateTransportCompliance(
      {
        crExpiryDate: '2026-06-20T00:00:00Z',
        transportLicenseExpiry: '2026-08-01T00:00:00Z',
      },
      referenceDate
    );
    assert.equal(result.status, 'EXPIRING_SOON');
    assert.equal(result.hasExpiredDocuments, false);
    assert.equal(result.hasExpiringSoonDocuments, true);
  });

  it('returns VALID when both licenses are comfortably beyond 30 days', () => {
    const result = calculateTransportCompliance(
      {
        crExpiryDate: '2026-12-31T00:00:00Z',
        transportLicenseExpiry: '2027-06-30T00:00:00Z',
      },
      referenceDate
    );
    assert.equal(result.status, 'VALID');
    assert.equal(result.hasExpiredDocuments, false);
    assert.equal(result.hasExpiringSoonDocuments, false);
  });
});

describe('lib/vendor: Saudi compliance and banking validators', () => {
  it('validateSaudiCrNumber accepts exact 10 digits and rejects invalid inputs', () => {
    assert.equal(validateSaudiCrNumber('1010123456'), true);
    assert.equal(validateSaudiCrNumber(' 1010123456 '), true);
    assert.equal(validateSaudiCrNumber('101012345'), false);
    assert.equal(validateSaudiCrNumber('10101234567'), false);
    assert.equal(validateSaudiCrNumber('101012345A'), false);
  });

  it('validateZatcaVatNumber accepts exact 15 digits and rejects invalid inputs', () => {
    assert.equal(validateZatcaVatNumber('300012345600003'), true);
    assert.equal(validateZatcaVatNumber(' 300012345600003 '), true);
    assert.equal(validateZatcaVatNumber('3000123456'), false);
    assert.equal(validateZatcaVatNumber('3000123456000039'), false);
  });

  it('validateSaudiIban accepts valid SA + 22 digits with or without spaces', () => {
    assert.equal(validateSaudiIban('SA0380000000608010167519'), true);
    assert.equal(validateSaudiIban('SA03 8000 0000 6080 1016 7519'), true);
    assert.equal(validateSaudiIban('sa03 8000 0000 6080 1016 7519'), true);
    assert.equal(validateSaudiIban('AE0380000000608010167519'), false);
    assert.equal(validateSaudiIban('SA038000000060801016'), false);
  });

  it('validateTransportLicenseNumber verifies permissible length', () => {
    assert.equal(validateTransportLicenseNumber('TGA-98765'), true);
    assert.equal(validateTransportLicenseNumber('12'), false);
    assert.equal(validateTransportLicenseNumber('   '), false);
  });
});

describe('lib/vendor: normalizeVendorInput', () => {
  it('parses, trims, and defaults fields correctly', () => {
    const raw = {
      name: '  Al-Buraq Transport  ',
      phone: ' +966501234567 ',
      contactPerson: 'Fahad Al-Otaibi',
      fleetSize: '18',
      rating: '4.8',
      paymentTerms: 'NET-15',
      status: 'ACTIVE',
      crNumber: ' 1010998877 ',
      crExpiryDate: '2026-11-30',
    };

    const normalized = normalizeVendorInput(raw);
    assert.equal(normalized.name, 'Al-Buraq Transport');
    assert.equal(normalized.phone, '+966501234567');
    assert.equal(normalized.contactPerson, 'Fahad Al-Otaibi');
    assert.equal(normalized.fleetSize, 18);
    assert.equal(normalized.rating, 4.8);
    assert.equal(normalized.paymentTerms, 'NET_15');
    assert.equal(normalized.status, 'ACTIVE');
    assert.equal(normalized.crNumber, '1010998877');
    assert.ok(normalized.crExpiryDate instanceof Date);
    assert.equal(normalized.country, 'SA');
    assert.equal(normalized.currency, 'SAR');
  });

  it('clamps invalid ratings to valid 1.0 - 5.0 range and fleetSize to non-negative', () => {
    const lowInput = normalizeVendorInput({ name: 'Test', contactPerson: 'Tester', phone: '123', rating: -2, fleetSize: -10 });
    assert.equal(lowInput.rating, 1.0);
    assert.equal(lowInput.fleetSize, 0);

    const highInput = normalizeVendorInput({ name: 'Test', contactPerson: 'Tester', phone: '123', rating: 12 });
    assert.equal(highInput.rating, 5.0);
  });
});
