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
  alias: { '@': webRoot },
});

const { parseOrderAttachmentProofs } = jiti(
  path.join(webRoot, 'lib/order-proofs.ts')
) as typeof import('@/lib/order-proofs');

describe('lib/order-proofs: parseOrderAttachmentProofs', () => {
  it('returns empty collections for missing or malformed payloads', () => {
    assert.deepEqual(parseOrderAttachmentProofs(null), {
      pickupProofs: [],
      deliveryProofs: [],
      otherProofs: [],
      referenceUrls: [],
      driverSignature: null,
      receiverSignature: null,
    });
    assert.deepEqual(parseOrderAttachmentProofs('not-valid-json').pickupProofs, []);
  });

  it('extracts plain attachment URLs and single JSON object proofs', () => {
    const plain = parseOrderAttachmentProofs('/api/storage?key=orders%2Fattachments%2Fdoc.pdf');
    assert.deepEqual(plain.referenceUrls, ['/api/storage?key=orders%2Fattachments%2Fdoc.pdf']);

    const singleObject = parseOrderAttachmentProofs(
      JSON.stringify({
        id: 'proof-pod-1',
        taskType: 'DROPOFF',
        photoUrl: '/api/storage?key=orders%2Fproofs%2Fpod.jpg',
        receiverName: 'Tariq',
        notes: 'Delivered to gate 4',
        signatureUri: 'data:image/png;base64,SIG_1',
      })
    );
    assert.equal(singleObject.deliveryProofs.length, 1);
    assert.equal(singleObject.deliveryProofs[0].receiverName, 'Tariq');
    assert.equal(singleObject.receiverSignature, 'data:image/png;base64,SIG_1');
  });

  it('separates pickup and delivery proof photos from driver completion arrays and ignores unrenderable device URIs', () => {
    const payload = JSON.stringify([
      {
        id: 'proof_pickup_1',
        taskType: 'PICKUP',
        photoUri: 'file:///var/mobile/local-only.jpg',
        photoUrl: '/api/storage?key=orders%2Fproofs%2Fpickup.jpg',
        locationAddress: 'Riyadh Depot',
        timestamp: '2026-12-05T08:00:00.000Z',
      },
      {
        id: 'proof_dropoff_2',
        taskType: 'DROPOFF',
        photoUri: 'file:///var/mobile/unaccessible.jpg',
      },
      {
        id: 'proof_dropoff_3',
        taskType: 'DROPOFF',
        photoUrl: 'https://bucket.s3.amazonaws.com/delivery.jpg',
        receiverName: 'Sami',
        notes: 'Signed cleanly',
        signatureUri: 'data:image/png;base64,RCV_SIG',
        driverSignatureUri: 'data:image/png;base64,DRV_SIG',
        timestamp: '2026-12-05T14:30:00.000Z',
      },
    ]);

    const parsed = parseOrderAttachmentProofs(payload);
    assert.equal(parsed.pickupProofs.length, 1);
    assert.equal(parsed.pickupProofs[0].photoUrl, '/api/storage?key=orders%2Fproofs%2Fpickup.jpg');
    assert.equal(parsed.deliveryProofs.length, 1);
    assert.equal(parsed.deliveryProofs[0].photoUrl, 'https://bucket.s3.amazonaws.com/delivery.jpg');
    assert.equal(parsed.deliveryProofs[0].receiverName, 'Sami');
    assert.equal(parsed.driverSignature, 'data:image/png;base64,DRV_SIG');
    assert.equal(parsed.receiverSignature, 'data:image/png;base64,RCV_SIG');
  });
});
