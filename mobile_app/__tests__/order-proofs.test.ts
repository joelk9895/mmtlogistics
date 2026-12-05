import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const orderProofUtils = mobileJiti(
  path.join(mobileRoot, 'src/utils/order-proofs.ts')
) as typeof import('../src/utils/order-proofs');

describe('utils/order-proofs', () => {
  it('returns empty collections for empty or non-JSON attachment references', () => {
    assert.deepEqual(orderProofUtils.extractMobileOrderProofs(null), {
      pickupProofs: [],
      deliveryProofs: [],
      otherProofs: [],
      driverSignature: null,
      receiverSignature: null,
    });
    assert.equal(orderProofUtils.hasAnyOrderProofPhotos('/uploads/plain.pdf'), false);
    assert.equal(orderProofUtils.hasAnyOrderProofPhotos('{broken-json'), false);
  });

  it('extracts pickup proof, delivery proof, and signatures cleanly from array payloads', () => {
    const rawAttachments = JSON.stringify([
      {
        id: 'p-1',
        taskType: 'PICKUP',
        photoUrl: '/api/storage?key=orders%2Fproofs%2Fpickup.jpg',
        locationAddress: 'Jeddah Port',
        notes: 'Loaded',
      },
      {
        id: 'p-2',
        taskType: 'DROPOFF',
        photoUrl: '/api/storage?key=orders%2Fproofs%2Fdelivery.jpg',
        receiverName: 'Nasser',
        signatureUri: 'data:image/png;base64,RCV',
        driverSignatureUri: 'data:image/png;base64,DRV',
      },
    ]);

    const extracted = orderProofUtils.extractMobileOrderProofs(rawAttachments);
    assert.equal(extracted.pickupProofs.length, 1);
    assert.equal(extracted.pickupProofs[0].photoUrl, '/api/storage?key=orders%2Fproofs%2Fpickup.jpg');
    assert.equal(extracted.deliveryProofs.length, 1);
    assert.equal(extracted.deliveryProofs[0].receiverName, 'Nasser');
    assert.equal(extracted.receiverSignature, 'data:image/png;base64,RCV');
    assert.equal(extracted.driverSignature, 'data:image/png;base64,DRV');
    assert.equal(orderProofUtils.hasAnyOrderProofPhotos(rawAttachments), true);
  });
});
