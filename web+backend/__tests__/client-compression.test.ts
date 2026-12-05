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
const jiti = createJiti(import.meta.url, { alias: { '@': webRoot } });

const clientCompression = jiti(path.join(webRoot, 'lib/client-image-compression.ts')) as typeof import('@/lib/client-image-compression');

describe('lib/client-image-compression', () => {
  it('applies compression policies selectively by folder and file size', () => {
    assert.equal(clientCompression.getClientCompressionPolicy('drivers/photos', 'image/png').shouldCompress, true);
    assert.equal(clientCompression.getClientCompressionPolicy('customers/contracts', 'image/jpeg').shouldCompress, false);
    assert.equal(clientCompression.getClientCompressionPolicy('drivers/photos', 'application/pdf').shouldCompress, false);

    assert.equal(clientCompression.shouldAttemptClientCompression(1024, 'image/jpeg', 'drivers/photos'), false);
    assert.equal(
      clientCompression.shouldAttemptClientCompression(200 * 1024, 'image/jpeg', 'drivers/photos'),
      true
    );
    assert.equal(
      clientCompression.shouldAttemptClientCompression(200 * 1024, 'image/jpeg', 'drivers/documents'),
      false
    );
  });

  it('scales dimensions proportionally within maxDimension without distortion', () => {
    assert.deepEqual(clientCompression.calculateTargetDimensions(600, 400, 800), { width: 600, height: 400 });
    assert.deepEqual(clientCompression.calculateTargetDimensions(1600, 800, 800), { width: 800, height: 400 });
    assert.deepEqual(clientCompression.calculateTargetDimensions(900, 1800, 900), { width: 450, height: 900 });
    assert.deepEqual(clientCompression.calculateTargetDimensions(0, 500, 800), { width: 1, height: 500 });
  });

  it('returns the original File safely when running outside a browser environment', async () => {
    const sampleFile = new File([Buffer.alloc(120 * 1024, 1)], 'receipt.jpg', { type: 'image/jpeg' });

    const processed = await clientCompression.compressImageFileForUpload(sampleFile, 'expenses/receipts');

    assert.equal(processed, sampleFile);
  });
});
