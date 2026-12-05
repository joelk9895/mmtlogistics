import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { rm } from 'node:fs/promises';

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

const storageLib = jiti(path.join(webRoot, 'lib/storage.ts')) as typeof import('@/lib/storage');
const { sessionState } = jiti(path.join(webRoot, '__tests__/mocks/session.ts')) as typeof import('./mocks/session');
const uploadRoute = jiti(path.join(webRoot, 'app/api/upload/route.ts')) as typeof import('@/app/api/upload/route');
const presignRoute = jiti(path.join(webRoot, 'app/api/upload/presign/route.ts')) as typeof import('@/app/api/upload/presign/route');
const storageRoute = jiti(path.join(webRoot, 'app/api/storage/route.ts')) as typeof import('@/app/api/storage/route');

describe('lib/storage validation, keys, and compression tiers', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    storageLib.clearPresignedReadCache();
    delete process.env.S3_BUCKET;
    delete process.env.BUCKET_NAME;
    delete process.env.S3_REGION;
    delete process.env.BUCKET_REGION;
    delete process.env.S3_ENDPOINT;
    delete process.env.S3_KEY_PREFIX;
    delete process.env.S3_FORCE_PATH_STYLE;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    storageLib.clearPresignedReadCache();
  });

  it('reads storage config and detects S3 availability cleanly', () => {
    assert.equal(storageLib.isS3Configured(), false);

    process.env.BUCKET_NAME = 'amplify-bound-bucket';
    process.env.BUCKET_REGION = 'ap-southeast-2';
    const amplifyConfig = storageLib.getStorageConfig();
    assert.equal(storageLib.isS3Configured(), true);
    assert.equal(amplifyConfig.bucket, 'amplify-bound-bucket');
    assert.equal(amplifyConfig.region, 'ap-southeast-2');

    process.env.S3_BUCKET = 'mmt-private-assets';
    process.env.S3_REGION = 'me-south-1';
    process.env.S3_ENDPOINT = 'https://r2.example.com';
    process.env.S3_FORCE_PATH_STYLE = 'true';
    process.env.S3_KEY_PREFIX = '/prod/';

    const config = storageLib.getStorageConfig();
    assert.equal(storageLib.isS3Configured(), true);
    assert.equal(config.bucket, 'mmt-private-assets');
    assert.equal(config.region, 'me-south-1');
    assert.equal(config.endpoint, 'https://r2.example.com');
    assert.equal(config.forcePathStyle, true);
    assert.equal(config.keyPrefix, 'prod');
  });

  it('normalizes storage folders and MIME types safely', () => {
    assert.equal(storageLib.normalizeStorageFolder('Drivers/Photos'), 'drivers/photos');
    assert.equal(storageLib.normalizeStorageFolder('unknown/path'), 'general');
    assert.equal(storageLib.normalizeStorageFolder(null), 'general');

    assert.equal(storageLib.normalizeMimeType('image/jpg; charset=utf-8'), 'image/jpeg');
    assert.equal(storageLib.normalizeMimeType(undefined, 'contract.PDF'), 'application/pdf');
    assert.equal(storageLib.normalizeMimeType('text/plain'), 'text/plain');
  });

  it('applies compression only to non-critical raster images', () => {
    assert.equal(storageLib.getCompressionPolicyForFolder('drivers/photos', 'image/jpeg').shouldCompress, true);
    assert.equal(storageLib.getCompressionPolicyForFolder('vehicles/photos', 'image/png').shouldCompress, true);
    assert.equal(storageLib.getCompressionPolicyForFolder('customers/logos', 'image/webp').shouldCompress, true);
    assert.equal(storageLib.getCompressionPolicyForFolder('expenses/receipts', 'image/jpeg').shouldCompress, true);
    assert.equal(storageLib.getCompressionPolicyForFolder('maintenance/photos', 'image/jpeg').shouldCompress, true);
    assert.equal(storageLib.getCompressionPolicyForFolder('orders/proofs', 'image/jpeg').shouldCompress, true);
    assert.equal(storageLib.getCompressionPolicyForFolder('orders/attachments', 'application/pdf').shouldCompress, false);

    assert.equal(storageLib.getCompressionPolicyForFolder('drivers/documents', 'image/jpeg').shouldCompress, false);
    assert.equal(storageLib.getCompressionPolicyForFolder('drivers/medical', 'image/png').shouldCompress, false);
    assert.equal(storageLib.getCompressionPolicyForFolder('vehicles/documents', 'image/jpeg').shouldCompress, false);
    assert.equal(storageLib.getCompressionPolicyForFolder('customers/contracts', 'image/jpeg').shouldCompress, false);
    assert.equal(storageLib.getCompressionPolicyForFolder('orders/signatures', 'image/png').shouldCompress, false);
  });

  it('validates allowed MIME types and file size boundaries', () => {
    assert.equal(
      storageLib.validateUploadFile({ filename: 'empty.jpg', contentType: 'image/jpeg', sizeBytes: 0 }).ok,
      false
    );
    assert.equal(
      storageLib.validateUploadFile({
        filename: 'huge.pdf',
        contentType: 'application/pdf',
        sizeBytes: storageLib.MAX_PRESIGN_UPLOAD_BYTES + 1,
      }).ok,
      false
    );
    assert.equal(
      storageLib.validateUploadFile({
        filename: 'payload.svg',
        contentType: 'image/svg+xml',
        sizeBytes: 1024,
      }).ok,
      false
    );

    const validResult = storageLib.validateUploadFile({
      filename: 'receipt.PNG',
      contentType: 'image/png',
      sizeBytes: 2048,
    });
    assert.deepEqual(validResult, { ok: true, normalizedMimeType: 'image/png' });
  });

  it('builds safe object keys and rejects path traversal attempts', () => {
    process.env.S3_KEY_PREFIX = 'staging';
    const key = storageLib.buildStorageObjectKey(
      'drivers/photos',
      'My Driver Photo (1).png',
      'image/webp',
      new Date('2026-12-05T00:00:00Z'),
      '11111111-2222-3333-4444-555555555555'
    );

    assert.equal(
      key,
      'staging/drivers/photos/2026/12/111111112222-my-driver-photo-1.webp'
    );
    assert.equal(storageLib.isSafeStorageKey(key), true);
    assert.equal(storageLib.isSafeStorageKey('../secret.txt'), false);
    assert.equal(storageLib.isSafeStorageKey('/etc/passwd'), false);
    assert.equal(storageLib.isSafeStorageKey('a\\b.jpg'), false);
    assert.equal(storageLib.isSafeStorageKey(''), false);

    const canonical = storageLib.toCanonicalStorageUrl(key);
    assert.equal(storageLib.extractStorageKey(canonical), key);
    assert.equal(storageLib.extractStorageKey('/api/storage?key=../bad'), null);
    assert.equal(storageLib.extractStorageKey('https://example.com/image.jpg'), null);
    assert.equal(storageLib.isLocalUploadsPath('/uploads/drivers/a.jpg'), 'drivers/a.jpg');
    assert.equal(storageLib.isLocalUploadsPath('/uploads/../secret'), null);
  });

  it('compresses oversized operational raster images cleanly and skips small or critical files', async () => {
    const smallBuffer = Buffer.alloc(1024, 1);
    const smallResult = await storageLib.compressRasterImageBufferIfEligible(
      smallBuffer,
      'image/png',
      'drivers/photos'
    );
    assert.equal(smallResult.wasCompressed, false);

    const sharpModule = await import('sharp');
    const largeRawImage = await sharpModule
      .default({
        create: {
          width: 2400,
          height: 1800,
          channels: 3,
          background: { r: 220, g: 180, b: 60 },
        },
      })
      .png({ compressionLevel: 0 })
      .toBuffer();

    assert.ok(largeRawImage.byteLength >= storageLib.CLIENT_COMPRESSION_MIN_BYTES);

    const compressedAvatar = await storageLib.compressRasterImageBufferIfEligible(
      largeRawImage,
      'image/png',
      'drivers/photos'
    );
    assert.equal(compressedAvatar.wasCompressed, true);
    assert.equal(compressedAvatar.contentType, 'image/webp');
    assert.ok(compressedAvatar.buffer.byteLength < largeRawImage.byteLength);

    const untouchedMedical = await storageLib.compressRasterImageBufferIfEligible(
      largeRawImage,
      'image/png',
      'drivers/medical'
    );
    assert.equal(untouchedMedical.wasCompressed, false);
    assert.equal(untouchedMedical.contentType, 'image/png');
    assert.equal(untouchedMedical.buffer.byteLength, largeRawImage.byteLength);
  });

  it('uploads to S3 adapter, issues presigned targets, and caches presigned read URLs', async () => {
    let putCalls = 0;
    let presignGetCalls = 0;

    const fakeAdapter: import('@/lib/storage').StorageClientAdapter = {
      async putObject() {
        putCalls += 1;
      },
      async presignPut({ key }) {
        return `https://s3.example.com/put/${key}`;
      },
      async presignGet({ key }) {
        presignGetCalls += 1;
        return `https://s3.example.com/get/${key}?sig=${presignGetCalls}`;
      },
    };

    const uploaded = await storageLib.uploadObjectToStorage(
      {
        filename: 'proof.jpg',
        contentType: 'image/jpeg',
        body: Buffer.from('jpeg-bytes'),
        folder: 'orders/proofs',
      },
      fakeAdapter
    );

    assert.equal(putCalls, 1);
    assert.equal(uploaded.provider, 's3');
    assert.ok(uploaded.url.startsWith('/api/storage?key='));

    const presignTarget = await storageLib.createPresignedUploadTarget(
      {
        filename: 'contract.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
        folder: 'customers/contracts',
      },
      fakeAdapter
    );

    assert.equal(presignTarget.mode, 's3');
    assert.equal(presignTarget.method, 'PUT');
    assert.ok(presignTarget.uploadUrl.startsWith('https://s3.example.com/put/'));

    const baseTime = 1_700_000_000_000;
    const firstRead = await storageLib.createPresignedReadUrl(uploaded.key, fakeAdapter, baseTime);
    const secondRead = await storageLib.createPresignedReadUrl(uploaded.key, fakeAdapter, baseTime + 5000);
    const expiredRead = await storageLib.createPresignedReadUrl(
      uploaded.key,
      fakeAdapter,
      baseTime + storageLib.PRESIGN_READ_CACHE_TTL_MS + 1000
    );

    assert.equal(firstRead, secondRead);
    assert.notEqual(expiredRead, firstRead);
    assert.equal(presignGetCalls, 2);
  });
});

describe('Upload, Presign, and Storage API Routes', () => {
  beforeEach(() => {
    sessionState.currentSession = null;
    delete process.env.S3_BUCKET;
  });

  it('rejects unauthenticated and CUSTOMER requests on upload, presign, and storage endpoints', async () => {
    const form = new FormData();
    form.append('file', new File(['abc'], 'a.jpg', { type: 'image/jpeg' }));

    assert.equal(
      (await uploadRoute.POST(new Request('http://localhost:3000/api/upload', { method: 'POST', body: form }))).status,
      401
    );

    sessionState.currentSession = { userId: 'cust-1', role: 'CUSTOMER' };

    assert.equal(
      (
        await presignRoute.POST(
          new Request('http://localhost:3000/api/upload/presign', {
            method: 'POST',
            body: JSON.stringify({ filename: 'a.jpg', contentType: 'image/jpeg', sizeBytes: 100 }),
          })
        )
      ).status,
      403
    );
    assert.equal(
      (await storageRoute.GET(new Request('http://localhost:3000/api/storage?key=a/b.jpg'))).status,
      403
    );
  });

  it('validates uploads, saves local fallback when S3 is unconfigured, and retrieves stored object cleanly', async () => {
    sessionState.currentSession = { userId: 'drv-1', role: 'DRIVER' };

    const presignRes = await presignRoute.POST(
      new Request('http://localhost:3000/api/upload/presign', {
        method: 'POST',
        body: JSON.stringify({
          filename: 'receipt.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 2048,
          folder: 'expenses/receipts',
        }),
      })
    );
    assert.equal(presignRes.status, 200);
    const presignJson = await presignRes.json();
    assert.equal(presignJson.mode, 'local');

    const formData = new FormData();
    formData.append('folder', 'expenses/receipts');
    formData.append('file', new File(['small-receipt-bytes'], 'receipt.jpg', { type: 'image/jpeg' }));

    const uploadRes = await uploadRoute.POST(
      new Request('http://localhost:3000/api/upload', {
        method: 'POST',
        body: formData,
      })
    );
    assert.equal(uploadRes.status, 200);
    const uploadJson = await uploadRes.json();
    assert.equal(uploadJson.success, true);
    assert.equal(uploadJson.provider, 'local');

    const badStorageRes = await storageRoute.GET(
      new Request('http://localhost:3000/api/storage?key=../etc/passwd')
    );
    assert.equal(badStorageRes.status, 400);

    const urlModeRes = await storageRoute.GET(
      new Request(`http://localhost:3000${uploadJson.url}&mode=url`)
    );
    assert.equal(urlModeRes.status, 200);
    const urlModeJson = await urlModeRes.json();
    assert.equal(urlModeJson.url, `/uploads/${uploadJson.key}`);

    const readRes = await storageRoute.GET(new Request(`http://localhost:3000${uploadJson.url}`));
    assert.equal(readRes.status, 200);
    assert.equal(await readRes.text(), 'small-receipt-bytes');

    const writtenPath = path.join(storageLib.getLocalUploadsRoot(), uploadJson.key);
    await rm(writtenPath, { force: true });

    const oversizedHeaderRes = await uploadRoute.POST(
      new Request('http://localhost:3000/api/upload', {
        method: 'POST',
        headers: {
          'content-length': String(storageLib.MAX_PROXY_UPLOAD_BYTES + 512 * 1024),
        },
        body: 'ignored',
      })
    );
    assert.equal(oversizedHeaderRes.status, 413);

    const malformedMultipartRes = await uploadRoute.POST(
      new Request('http://localhost:3000/api/upload', {
        method: 'POST',
        headers: { 'content-type': 'multipart/form-data; boundary=broken' },
        body: '--broken\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\n\r\npartial',
      })
    );
    assert.equal(malformedMultipartRes.status, 400);
  });

  it('includes AWS_SESSION_TOKEN in STS presigned URLs and isolates explicit S3 keys from runtime session tokens', async () => {
    delete process.env.S3_ACCESS_KEY_ID;
    delete process.env.S3_SECRET_ACCESS_KEY;
    delete process.env.S3_SESSION_TOKEN;
    process.env.S3_BUCKET = 'mmt-amplify-bucket';
    process.env.S3_REGION = 'ap-south-1';
    process.env.AWS_ACCESS_KEY_ID = 'ASIATEMPKEY123456789';
    process.env.AWS_SECRET_ACCESS_KEY = 'temp-secret-key';
    process.env.AWS_SESSION_TOKEN = 'temp-sts-session-token';

    const stsConfig = storageLib.getStorageConfig();
    assert.equal(stsConfig.accessKeyId, 'ASIATEMPKEY123456789');
    assert.equal(stsConfig.sessionToken, 'temp-sts-session-token');

    const stsUploadTarget = await storageLib.createPresignedUploadTarget({
      filename: 'iqama.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1024,
      folder: 'drivers/documents',
    });
    assert.equal(stsUploadTarget.mode, 's3');
    assert.match(stsUploadTarget.uploadUrl, /X-Amz-Security-Token=temp-sts-session-token/);

    const stsReadUrlFirst = await storageLib.createPresignedReadUrl('drivers/documents/2026/12/a.pdf');
    assert.match(stsReadUrlFirst, /X-Amz-Security-Token=temp-sts-session-token/);

    process.env.S3_ACCESS_KEY_ID = 'AKIAPERMANENTKEY1234';
    process.env.S3_SECRET_ACCESS_KEY = 'permanent-secret-key';

    const explicitConfig = storageLib.getStorageConfig();
    assert.equal(explicitConfig.accessKeyId, 'AKIAPERMANENTKEY1234');
    assert.equal(explicitConfig.sessionToken, null);

    const explicitReadUrl = await storageLib.createPresignedReadUrl('drivers/documents/2026/12/a.pdf');
    assert.doesNotMatch(explicitReadUrl, /X-Amz-Security-Token=/);
    assert.match(explicitReadUrl, /AKIAPERMANENTKEY1234/);
  });
});
