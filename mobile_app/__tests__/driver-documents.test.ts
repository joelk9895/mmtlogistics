import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const driverDocsUtils = mobileJiti(
  path.join(mobileRoot, 'src/utils/driver-documents.ts')
) as typeof import('../src/utils/driver-documents');

describe('utils/driver-documents', () => {
  it('routes vehicle, medical, and legal uploads to the correct storage folder', () => {
    assert.equal(driverDocsUtils.getDriverUploadFolder('vehicle', 'ISTIMARA'), 'vehicles/documents');
    assert.equal(driverDocsUtils.getDriverUploadFolder('driver', 'MEDICAL_CERTIFICATE'), 'drivers/medical');
    assert.equal(driverDocsUtils.getDriverUploadFolder('driver', 'DRUG_TEST'), 'drivers/medical');
    assert.equal(driverDocsUtils.getDriverUploadFolder('driver', 'IQAMA'), 'drivers/documents');
    assert.equal(driverDocsUtils.getDriverUploadFolder('driver', 'PASSPORT'), 'drivers/documents');
  });

  it('formats known and custom driver and vehicle document type labels cleanly', () => {
    assert.equal(driverDocsUtils.formatDriverDocTypeLabel('SAUDI_POLICE_CLEARANCE'), 'Saudi Police Clearance');
    assert.equal(driverDocsUtils.formatDriverDocTypeLabel('EMPLOYMENT_CONTRACT'), 'Employment Contract');
    assert.equal(driverDocsUtils.formatDriverDocTypeLabel('CUSTOM_PERMIT'), 'CUSTOM PERMIT');
    assert.equal(driverDocsUtils.formatDriverDocTypeLabel(null), 'Document');

    assert.equal(driverDocsUtils.formatVehicleDocTypeLabel('INSURANCE_POLICY'), 'Insurance Policy');
    assert.equal(driverDocsUtils.formatVehicleDocTypeLabel('MVPI_FAHAS'), 'MVPI (Fahas) Certificate');
    assert.equal(driverDocsUtils.formatVehicleDocTypeLabel('TGA_OPERATION_CARD'), 'TGA Operation Card');
    assert.equal(driverDocsUtils.formatVehicleDocTypeLabel(null), 'Vehicle Document');

    const matchedUrl = driverDocsUtils.findMatchingVehicleDocumentUrl(
      [
        { documentType: 'ISTIMARA', fileUrl: null },
        { documentType: 'INSURANCE_POLICY', fileUrl: '/api/storage?key=vehicles%2Fdocuments%2Fins.pdf' },
      ],
      ['INSURANCE_POLICY', 'INSURANCE']
    );
    assert.equal(matchedUrl, '/api/storage?key=vehicles%2Fdocuments%2Fins.pdf');
    assert.equal(driverDocsUtils.findMatchingVehicleDocumentUrl([], ['ISTIMARA']), null);
  });

  it('groups checklist items in canonical section order and detects PDF URIs safely', () => {
    const grouped = driverDocsUtils.groupDriverChecklistItems([
      {
        docType: 'SAUDI_POLICE_CLEARANCE',
        label: 'Saudi Police Clearance',
        section: 'Compliance',
        storageFolder: 'drivers/documents',
        hasFile: false,
        expiryStatus: 'NO_EXPIRY',
      },
      {
        docType: 'IQAMA',
        label: 'Iqama / Resident ID',
        section: 'Residency & Passport',
        storageFolder: 'drivers/documents',
        hasFile: true,
        expiryStatus: 'VALID',
      },
      {
        docType: 'EXTRA',
        label: 'Extra Doc',
        section: 'Supplemental',
        storageFolder: 'drivers/documents',
        hasFile: false,
        expiryStatus: 'NO_EXPIRY',
      },
    ]);

    assert.equal(grouped.length, 3);
    assert.equal(grouped[0].section, 'Residency & Passport');
    assert.equal(grouped[1].section, 'Compliance');
    assert.equal(grouped[2].section, 'Other');

    assert.equal(
      driverDocsUtils.isPdfDocumentUri('https://bucket.s3.amazonaws.com/doc.pdf?X-Amz-Signature=123'),
      true
    );
    assert.equal(driverDocsUtils.isPdfDocumentUri('/api/storage?key=drivers%2Fdocuments%2Fscan.jpg'), false);
    assert.equal(driverDocsUtils.isPdfDocumentUri(null), false);
  });

  it('parses optional document expiry dates across standard formats and rejects invalid input', () => {
    assert.deepEqual(driverDocsUtils.parseOptionalDocumentExpiryIso(''), {
      ok: true,
      isoDate: undefined,
    });
    assert.deepEqual(driverDocsUtils.parseOptionalDocumentExpiryIso('2027-12-31'), {
      ok: true,
      isoDate: '2027-12-31T00:00:00.000Z',
    });
    assert.deepEqual(driverDocsUtils.parseOptionalDocumentExpiryIso('31/12/2027'), {
      ok: true,
      isoDate: '2027-12-31T00:00:00.000Z',
    });
    assert.equal(driverDocsUtils.parseOptionalDocumentExpiryIso('not-a-date').ok, false);
  });
});
