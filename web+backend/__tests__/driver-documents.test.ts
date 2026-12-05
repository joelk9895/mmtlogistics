import { afterEach, beforeEach, describe, it } from 'node:test';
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
    '@/lib/prisma': path.join(webRoot, '__tests__/mocks/prisma.ts'),
    '@/lib/session': path.join(webRoot, '__tests__/mocks/session.ts'),
    '@/lib/auth': path.join(webRoot, '__tests__/mocks/auth.ts'),
    '@': webRoot,
  },
});

const driverDocumentsLib = jiti(path.join(webRoot, 'lib/driver-documents.ts')) as typeof import('@/lib/driver-documents');
const driverDocumentStore = jiti(path.join(webRoot, 'lib/driver-document-store.ts')) as typeof import('@/lib/driver-document-store');
const adminDocumentsRoute = jiti(path.join(webRoot, 'app/api/drivers/[id]/documents/route.ts')) as typeof import('@/app/api/drivers/[id]/documents/route');
const adminDocumentDetailRoute = jiti(path.join(webRoot, 'app/api/drivers/[id]/documents/[docId]/route.ts')) as typeof import('@/app/api/drivers/[id]/documents/[docId]/route');
const driverSelfDocumentsRoute = jiti(path.join(webRoot, 'app/api/driver/documents/route.ts')) as typeof import('@/app/api/driver/documents/route');
const { prismaState } = jiti(path.join(webRoot, '__tests__/mocks/prisma.ts')) as typeof import('./mocks/prisma');
const { sessionState } = jiti(path.join(webRoot, '__tests__/mocks/session.ts')) as typeof import('./mocks/session');

function buildDriverProfile(overrides: Partial<import('@/lib/driver-documents').DriverProfileDocumentSource> = {}) {
  return {
    iqamaNumber: '2489001122',
    iqamaExpiryDate: '2026-12-20T00:00:00.000Z',
    nationalIdNumber: null,
    borderNumber: 'B-9912',
    passportNumber: 'M8822110',
    passportIssueDate: '2020-01-01T00:00:00.000Z',
    passportExpiryDate: '2030-01-01T00:00:00.000Z',
    visaType: 'WORK_VISA',
    visaExpiryDate: '2025-01-01T00:00:00.000Z',
    contractNumber: 'CTR-2026-09',
    contractStartDate: '2025-06-01T00:00:00.000Z',
    contractEndDate: '2027-06-01T00:00:00.000Z',
    gosiNumber: 'GOSI-772',
    licenseNumber: 'LIC-4421',
    licenseType: 'HEAVY_EQUIPMENT',
    licenseIssueDate: '2022-05-01T00:00:00.000Z',
    licenseExpiryDate: '2028-05-01T00:00:00.000Z',
    hazmatCertified: true,
    defensiveDrivingCert: true,
    waselRegistrationNumber: 'WASEL-881',
    tgaCardNumber: 'TGA-3310',
    tgaCardExpiry: '2027-02-01T00:00:00.000Z',
    medicalCertificateUrl: '/api/storage?key=drivers%2Fmedical%2Ffit.pdf',
    medicalCertExpiry: '2026-12-15T00:00:00.000Z',
    medicalFitness: 'FIT',
    drugTestDate: '2026-01-10T00:00:00.000Z',
    drugTestResult: 'VERIFIED',
    backgroundCheckStatus: 'VERIFIED',
    backgroundCheckDate: '2025-11-10T00:00:00.000Z',
    saudiPoliceCheck: 'VERIFIED',
    saudiPoliceCheckDate: '2025-11-15T00:00:00.000Z',
    homeCountryClearance: 'VERIFIED',
    homeCountryClearanceDate: '2025-10-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('lib/driver-documents catalog and validation', () => {
  it('validates driver document types and maps medical vs legal storage folders', () => {
    assert.equal(driverDocumentsLib.isValidDriverDocumentType('PASSPORT'), true);
    assert.equal(driverDocumentsLib.isValidDriverDocumentType('EMPLOYMENT_CONTRACT'), true);
    assert.equal(driverDocumentsLib.isValidDriverDocumentType('INVALID_DOC'), false);

    assert.equal(driverDocumentsLib.getStorageFolderForDriverDocType('MEDICAL_CERTIFICATE'), 'drivers/medical');
    assert.equal(driverDocumentsLib.getStorageFolderForDriverDocType('DRUG_TEST'), 'drivers/medical');
    assert.equal(driverDocumentsLib.getStorageFolderForDriverDocType('IQAMA'), 'drivers/documents');
    assert.equal(driverDocumentsLib.getStorageFolderForDriverDocType('PASSPORT'), 'drivers/documents');
  });

  it('computes document expiry states across expired, expiring soon, valid, and missing dates', () => {
    const referenceNow = new Date('2026-12-06T00:00:00.000Z');

    assert.equal(driverDocumentsLib.computeDocumentExpiryStatus(null, referenceNow), 'NO_EXPIRY');
    assert.equal(driverDocumentsLib.computeDocumentExpiryStatus('not-a-date', referenceNow), 'NO_EXPIRY');
    assert.equal(driverDocumentsLib.computeDocumentExpiryStatus('2026-12-01T00:00:00.000Z', referenceNow), 'EXPIRED');
    assert.equal(driverDocumentsLib.computeDocumentExpiryStatus('2026-12-20T00:00:00.000Z', referenceNow), 'EXPIRING_SOON');
    assert.equal(driverDocumentsLib.computeDocumentExpiryStatus('2027-06-01T00:00:00.000Z', referenceNow), 'VALID');
  });

  it('builds complete checklist for all UI documents and computes summary counts', () => {
    const referenceNow = new Date('2026-12-06T00:00:00.000Z');
    const driver = buildDriverProfile();
    const storedRecords = [
      {
        id: 'doc-iqama',
        docType: 'IQAMA',
        title: 'Iqama Front & Back',
        fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fiqama.pdf',
        referenceNo: '2489001122',
        issueDate: null,
        expiryDate: '2026-12-20T00:00:00.000Z',
        notes: null,
        createdAt: '2026-12-05T10:00:00.000Z',
      },
      {
        id: 'doc-passport',
        docType: 'PASSPORT',
        title: 'Passport Copy',
        fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fpassport.jpg',
        referenceNo: null,
        issueDate: null,
        expiryDate: null,
        notes: 'Clear scan',
        createdAt: '2026-12-05T11:00:00.000Z',
      },
    ];

    const checklist = driverDocumentsLib.buildDriverDocumentChecklist(driver, storedRecords, referenceNow);
    const summary = driverDocumentsLib.summarizeDriverDocumentChecklist(checklist);

    assert.equal(checklist.length, driverDocumentsLib.DRIVER_DOCUMENT_CATALOG.length);

    const iqamaEntry = checklist.find((item) => item.docType === 'IQAMA');
    assert.equal(iqamaEntry?.hasFile, true);
    assert.equal(iqamaEntry?.expiryStatus, 'EXPIRING_SOON');

    const passportEntry = checklist.find((item) => item.docType === 'PASSPORT');
    assert.equal(passportEntry?.fileUrl, '/api/storage?key=drivers%2Fdocuments%2Fpassport.jpg');
    assert.equal(passportEntry?.referenceNo, 'M8822110');
    assert.equal(passportEntry?.expiryStatus, 'VALID');

    const medicalEntry = checklist.find((item) => item.docType === 'MEDICAL_CERTIFICATE');
    assert.equal(medicalEntry?.fileUrl, '/api/storage?key=drivers%2Fmedical%2Ffit.pdf');
    assert.equal(medicalEntry?.hasFile, true);

    assert.equal(summary.uploadedCount, 3);
    assert.equal(summary.missingCount, checklist.length - 3);
    assert.equal(summary.expiringSoonCount, 2);
    assert.equal(summary.expiredCount, 1);
  });

  it('validates document input payloads and rejects malformed dates or unsupported types', () => {
    const valid = driverDocumentsLib.parseDriverDocumentInput({
      docType: 'SAUDI_POLICE_CLEARANCE',
      fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fpolice.pdf',
      issueDate: '2026-01-15',
    });

    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.value.title, 'Saudi Police Clearance');
      assert.equal(valid.value.docType, 'SAUDI_POLICE_CLEARANCE');
    }

    const unsupportedType = driverDocumentsLib.parseDriverDocumentInput({
      docType: 'FAKE_DOCUMENT',
      title: 'Invalid',
    });
    assert.equal(unsupportedType.ok, false);

    const invalidDate = driverDocumentsLib.parseDriverDocumentInput({
      docType: 'IQAMA',
      title: 'Iqama',
      expiryDate: 'not-valid',
    });
    assert.equal(invalidDate.ok, false);
  });

  it('parses form attachment maps and builds identity overview with document URLs', () => {
    const attachments = driverDocumentsLib.parseUploadedDocumentAttachments({
      IQAMA: ' /api/storage?key=drivers%2Fdocuments%2Fiqama.jpg ',
      PASSPORT: '',
      OTHER: '/api/storage?key=ignored.jpg',
      UNKNOWN: '/api/storage?key=ignored.jpg',
    });

    assert.deepEqual(attachments, [
      { docType: 'IQAMA', fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fiqama.jpg' },
      { docType: 'PASSPORT', fileUrl: null },
    ]);

    const overview = driverDocumentsLib.buildIdentityOverviewWithDocumentUrls(
      buildDriverProfile(),
      [
        {
          id: 'doc-visa',
          docType: 'VISA',
          title: 'Work Visa',
          fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fvisa.pdf',
          createdAt: '2026-12-05T12:00:00.000Z',
        },
      ]
    );

    assert.equal(overview.passportNumber, 'M8822110');
    assert.equal(overview.documentUrls.VISA, '/api/storage?key=drivers%2Fdocuments%2Fvisa.pdf');
    assert.equal(overview.documentUrls.MEDICAL_CERTIFICATE, '/api/storage?key=drivers%2Fmedical%2Ffit.pdf');
  });
});

describe('lib/driver-document-store persistence helpers', () => {
  const originalFindFirst = prismaState.driverDocumentFindFirst;
  const originalCreate = prismaState.driverDocumentCreate;
  const originalUpdate = prismaState.driverDocumentUpdate;
  const originalDeleteMany = prismaState.driverDocumentDeleteMany;
  const originalDriverUpdate = prismaState.driverUpdate;

  beforeEach(() => {
    prismaState.driverDocumentFindFirst = originalFindFirst;
    prismaState.driverDocumentCreate = originalCreate;
    prismaState.driverDocumentUpdate = originalUpdate;
    prismaState.driverDocumentDeleteMany = originalDeleteMany;
    prismaState.driverUpdate = originalDriverUpdate;
  });

  afterEach(() => {
    prismaState.driverDocumentFindFirst = originalFindFirst;
    prismaState.driverDocumentCreate = originalCreate;
    prismaState.driverDocumentUpdate = originalUpdate;
    prismaState.driverDocumentDeleteMany = originalDeleteMany;
    prismaState.driverUpdate = originalDriverUpdate;
  });

  it('replaces existing slot documents and syncs medicalCertificateUrl on Driver', async () => {
    const updatedRecords: unknown[] = [];
    const syncedDrivers: unknown[] = [];

    prismaState.driverDocumentFindFirst = async () => ({
      id: 'existing-med-id',
      docType: 'MEDICAL_CERTIFICATE',
    });
    prismaState.driverDocumentUpdate = async (args) => {
      updatedRecords.push(args);
      return { id: args.where.id, ...args.data };
    };
    prismaState.driverUpdate = async (args) => {
      syncedDrivers.push(args);
      return { id: args.where.id, ...args.data };
    };

    const result = await driverDocumentStore.saveDriverDocumentRecord({
      driverId: 'drv-1',
      driverProfile: buildDriverProfile({ medicalCertificateUrl: null }),
      docType: 'MEDICAL_CERTIFICATE',
      title: 'Medical Fitness Certificate',
      fileUrl: '/api/storage?key=drivers%2Fmedical%2Fnew-fit.pdf',
      referenceNo: null,
      issueDate: null,
      expiryDate: null,
      notes: 'Annual exam',
      replaceExistingType: true,
    });

    assert.equal(result.id, 'existing-med-id');
    assert.equal(updatedRecords.length, 1);
    assert.equal(syncedDrivers.length, 1);
  });

  it('syncs uploaded and cleared document attachments from driver form submissions', async () => {
    const createdDocTypes: string[] = [];
    const deletedDocTypes: string[] = [];

    prismaState.driverDocumentFindFirst = async () => null;
    prismaState.driverDocumentCreate = async (args) => {
      createdDocTypes.push(args.data.docType);
      return { id: `created-${args.data.docType}`, ...args.data };
    };
    prismaState.driverDocumentDeleteMany = async (args) => {
      deletedDocTypes.push(args.where.docType);
      return { count: 1 };
    };
    prismaState.driverUpdate = async () => ({ id: 'drv-1' });

    await driverDocumentStore.syncDriverFormDocumentAttachments(
      'drv-1',
      buildDriverProfile({ medicalCertificateUrl: null }),
      {
        IQAMA: '/api/storage?key=drivers%2Fdocuments%2Fiqama.jpg',
        PASSPORT: '',
      }
    );

    assert.deepEqual(createdDocTypes, ['IQAMA']);
    assert.deepEqual(deletedDocTypes, ['PASSPORT']);
  });
});

describe('API driver documents routes', () => {
  const originalDriverFindUnique = prismaState.driverFindUnique;
  const originalDocFindFirst = prismaState.driverDocumentFindFirst;
  const originalDocCreate = prismaState.driverDocumentCreate;
  const originalDocDelete = prismaState.driverDocumentDelete;
  const originalVehicleDocCreate = prismaState.vehicleDocumentCreate;

  beforeEach(() => {
    sessionState.currentSession = null;
    prismaState.driverFindUnique = originalDriverFindUnique;
    prismaState.driverDocumentFindFirst = originalDocFindFirst;
    prismaState.driverDocumentCreate = originalDocCreate;
    prismaState.driverDocumentDelete = originalDocDelete;
    prismaState.vehicleDocumentCreate = originalVehicleDocCreate;
  });

  afterEach(() => {
    sessionState.currentSession = null;
    prismaState.driverFindUnique = originalDriverFindUnique;
    prismaState.driverDocumentFindFirst = originalDocFindFirst;
    prismaState.driverDocumentCreate = originalDocCreate;
    prismaState.driverDocumentDelete = originalDocDelete;
    prismaState.vehicleDocumentCreate = originalVehicleDocCreate;
  });

  it('rejects unauthenticated requests and missing drivers on /api/drivers/[id]/documents', async () => {
    const unauthorizedResponse = await adminDocumentsRoute.GET(
      new Request('http://localhost:3000/api/drivers/drv-1/documents'),
      { params: Promise.resolve({ id: 'drv-1' }) }
    );
    assert.equal(unauthorizedResponse.status, 401);

    sessionState.currentSession = { userId: 'adm-1', role: 'ADMIN', email: 'admin@mmt.sa' };
    prismaState.driverFindUnique = async () => null;

    const notFoundResponse = await adminDocumentsRoute.GET(
      new Request('http://localhost:3000/api/drivers/missing/documents'),
      { params: Promise.resolve({ id: 'missing' }) }
    );
    assert.equal(notFoundResponse.status, 404);
  });

  it('returns checklist and creates/deletes documents via /api/drivers/[id]/documents', async () => {
    sessionState.currentSession = { userId: 'adm-1', role: 'ADMIN', email: 'admin@mmt.sa' };
    prismaState.driverFindUnique = async () => ({
      id: 'drv-1',
      ...buildDriverProfile(),
      documents: [
        {
          id: 'doc-1',
          docType: 'PASSPORT',
          title: 'Passport Copy',
          fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fpassport.pdf',
          createdAt: '2026-12-05T10:00:00.000Z',
        },
      ],
    });

    const getResponse = await adminDocumentsRoute.GET(
      new Request('http://localhost:3000/api/drivers/drv-1/documents'),
      { params: Promise.resolve({ id: 'drv-1' }) }
    );
    assert.equal(getResponse.status, 200);
    const getBody = await getResponse.json();
    assert.equal(getBody.documents.length, 1);
    assert.equal(getBody.checklist.length, driverDocumentsLib.DRIVER_DOCUMENT_CATALOG.length);
    assert.equal(getBody.summary.uploadedCount, 2);

    const invalidPostResponse = await adminDocumentsRoute.POST(
      new Request('http://localhost:3000/api/drivers/drv-1/documents', {
        method: 'POST',
        body: JSON.stringify({ docType: 'UNSUPPORTED_DOC', title: 'Bad' }),
      }),
      { params: Promise.resolve({ id: 'drv-1' }) }
    );
    assert.equal(invalidPostResponse.status, 400);

    prismaState.driverDocumentFindFirst = async () => null;
    prismaState.driverDocumentCreate = async (args) => ({
      id: 'doc-new',
      createdAt: '2026-12-06T00:00:00.000Z',
      ...args.data,
    });

    const validPostResponse = await adminDocumentsRoute.POST(
      new Request('http://localhost:3000/api/drivers/drv-1/documents', {
        method: 'POST',
        body: JSON.stringify({
          docType: 'EMPLOYMENT_CONTRACT',
          fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fcontract.pdf',
        }),
      }),
      { params: Promise.resolve({ id: 'drv-1' }) }
    );
    assert.equal(validPostResponse.status, 201);
    const postBody = await validPostResponse.json();
    assert.equal(postBody.document.docType, 'EMPLOYMENT_CONTRACT');

    prismaState.driverDocumentFindFirst = async () => ({
      id: 'doc-new',
      driverId: 'drv-1',
      docType: 'EMPLOYMENT_CONTRACT',
      fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fcontract.pdf',
    });
    prismaState.driverDocumentDelete = async () => ({ id: 'doc-new' });

    const deleteResponse = await adminDocumentDetailRoute.DELETE(
      new Request('http://localhost:3000/api/drivers/drv-1/documents/doc-new', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ id: 'drv-1', docId: 'doc-new' }) }
    );
    assert.equal(deleteResponse.status, 200);
    const deleteBody = await deleteResponse.json();
    assert.equal(deleteBody.success, true);
  });

  it('serves driver checklist and handles driver and vehicle uploads on /api/driver/documents', async () => {
    sessionState.currentSession = {
      userId: 'usr-drv',
      role: 'DRIVER',
      email: 'driver@mmt.sa',
      driverId: 'drv-9',
    };
    prismaState.driverFindUnique = async () => ({
      id: 'drv-9',
      ...buildDriverProfile(),
      documents: [],
      primaryVehicle: {
        id: 'veh-1',
        licensePlate: 'ABC-1234',
        make: 'MAN',
        model: 'TGX',
        year: 2024,
        istimaraExpiry: '2027-01-01T00:00:00.000Z',
        vehicleDocuments: [],
      },
    });

    const getResponse = await driverSelfDocumentsRoute.GET(
      new Request('http://localhost:3000/api/driver/documents')
    );
    assert.equal(getResponse.status, 200);
    const getBody = await getResponse.json();
    assert.equal(getBody.checklist.length, driverDocumentsLib.DRIVER_DOCUMENT_CATALOG.length);
    assert.equal(getBody.identityOverview.passportNumber, 'M8822110');

    prismaState.driverDocumentCreate = async (args) => ({
      id: 'drv-doc-9',
      ...args.data,
    });
    const postDriverDoc = await driverSelfDocumentsRoute.POST(
      new Request('http://localhost:3000/api/driver/documents', {
        method: 'POST',
        body: JSON.stringify({
          docType: 'DRUG_TEST',
          title: 'Annual Drug Test',
          fileUrl: '/api/storage?key=drivers%2Fmedical%2Fdrug-test.pdf',
        }),
      })
    );
    assert.equal(postDriverDoc.status, 200);
    const driverDocBody = await postDriverDoc.json();
    assert.equal(driverDocBody.document.docType, 'DRUG_TEST');

    prismaState.vehicleDocumentCreate = async (args) => ({
      id: 'veh-doc-1',
      ...args.data,
    });
    const postVehicleDoc = await driverSelfDocumentsRoute.POST(
      new Request('http://localhost:3000/api/driver/documents', {
        method: 'POST',
        body: JSON.stringify({
          forVehicle: true,
          docType: 'ISTIMARA',
          title: 'Istimara Scan',
          fileUrl: '/api/storage?key=vehicles%2Fdocuments%2Fistimara.pdf',
        }),
      })
    );
    assert.equal(postVehicleDoc.status, 200);
    const vehicleDocBody = await postVehicleDoc.json();
    assert.equal(vehicleDocBody.document.documentType, 'ISTIMARA');

    assert.equal(driverDocumentsLib.isValidVehicleDocumentType('MVPI_CERTIFICATE'), true);
    assert.equal(driverDocumentsLib.isValidVehicleDocumentType('INVALID_VEH_DOC'), false);

    const invalidVehicleDoc = await driverSelfDocumentsRoute.POST(
      new Request('http://localhost:3000/api/driver/documents', {
        method: 'POST',
        body: JSON.stringify({
          forVehicle: true,
          docType: 'INVALID_VEH_DOC',
          title: 'Invalid Doc',
        }),
      })
    );
    assert.equal(invalidVehicleDoc.status, 400);
  });
});
