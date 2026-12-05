import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';
import path from 'node:path';

const { compressImageForFolder, getMobileCompressionPolicy } = mobileJiti(
  path.join(mobileRoot, 'src/utils/image-compression.ts')
) as typeof import('../src/utils/image-compression');
const { manipulatorState } = mobileJiti(
  path.join(mobileRoot, '__tests__/mocks/expo-image-manipulator.ts')
) as typeof import('./mocks/expo-image-manipulator');

describe('utils/image-compression', () => {
  beforeEach(() => {
    manipulatorState.calls = [];
    manipulatorState.shouldFail = false;
  });

  it('compresses operational images and leaves compliance documents and PDFs untouched', async () => {
    assert.equal(getMobileCompressionPolicy('expenses/receipts', 'image/jpeg').shouldCompress, true);
    assert.equal(getMobileCompressionPolicy('drivers/documents', 'image/jpeg').shouldCompress, false);
    assert.equal(getMobileCompressionPolicy('expenses/receipts', 'application/pdf').shouldCompress, false);

    const compressedReceipt = await compressImageForFolder(
      'file:///tmp/receipt.png',
      'image/png',
      'expenses/receipts',
      'receipt.png'
    );
    assert.equal(compressedReceipt.wasCompressed, true);
    assert.equal(compressedReceipt.mimeType, 'image/jpeg');
    assert.equal(compressedReceipt.fileName, 'receipt.jpg');
    assert.equal(manipulatorState.calls.length, 1);

    const rawIqama = await compressImageForFolder(
      'file:///tmp/iqama.jpg',
      'image/jpeg',
      'drivers/documents',
      'iqama.jpg'
    );
    assert.equal(rawIqama.wasCompressed, false);
    assert.equal(rawIqama.uri, 'file:///tmp/iqama.jpg');
    assert.equal(manipulatorState.calls.length, 1);
  });

  it('falls back to original URI cleanly when image manipulation throws', async () => {
    manipulatorState.shouldFail = true;

    const result = await compressImageForFolder(
      'file:///tmp/defect.jpg',
      'image/jpeg',
      'maintenance/photos',
      'defect.jpg'
    );

    assert.equal(result.wasCompressed, false);
    assert.equal(result.uri, 'file:///tmp/defect.jpg');
  });

  it('converts HEIC compliance photos to JPEG and infers missing MIME types from file names', async () => {
    const converted = await (
      mobileJiti(path.join(mobileRoot, 'src/utils/image-compression.ts')) as typeof import('../src/utils/image-compression')
    ).compressImageForFolder('file:///tmp/iqama.HEIC', 'image/heic', 'drivers/documents', 'iqama.HEIC');

    assert.equal(converted.mimeType, 'image/jpeg');
    assert.equal(converted.fileName, 'iqama.jpg');
    assert.equal(converted.wasCompressed, false);
    assert.equal(manipulatorState.calls.length, 1);

    const compressionHelpers = mobileJiti(
      path.join(mobileRoot, 'src/utils/image-compression.ts')
    ) as typeof import('../src/utils/image-compression');
    assert.equal(compressionHelpers.inferUploadMimeType('passport.png', 'application/octet-stream'), 'image/png');
    assert.equal(compressionHelpers.ensureUploadFileExtension('scan', 'application/pdf'), 'scan.pdf');
    assert.equal(compressionHelpers.isHeicImage('image/heif', 'photo.jpg'), true);
  });
});
