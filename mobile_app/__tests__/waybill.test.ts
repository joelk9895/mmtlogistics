import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const waybillUtils = mobileJiti(
  path.join(mobileRoot, 'src/utils/waybill.ts')
) as typeof import('../src/utils/waybill');

describe('utils/waybill', () => {
  it('buildSampleWaybillState returns sample defaults with formatted date', () => {
    const sample = waybillUtils.buildSampleWaybillState(new Date('2026-11-24T10:00:00.000Z'));

    assert.equal(sample.serialNo, 'WB-102934');
    assert.equal(sample.waybillDate, '24 / 11 / 2026');
    assert.equal(sample.customer, 'Almarai Food Logistics Co.');
  });

  it('buildWaybillStateFromOrder formats live order fields and extracts array attachment signatures', () => {
    const state = waybillUtils.buildWaybillStateFromOrder(
      {
        id: 'ord-42',
        trackingNumber: 'TRK-7712',
        createdAt: '2026-12-05T08:00:00.000Z',
        actualPickup: '2026-12-05T09:15:00.000Z',
        actualDelivery: null,
        cargoDescription: 'Medical Cold Chain',
        pallets: 12,
        weightKg: 6500,
        requestedBy: 'Sami Logistics',
        handledBy: 'Ops Lead',
        receiver: 'Khalid',
        customer: { companyName: 'Saudi Med Corp' },
        vehicle: { make: 'Volvo', model: 'FH16', licensePlate: 'KSA-991', fleetNumber: 'VH-12' },
        locations: [
          { type: 'PICKUP', address: 'Port Gate 3', city: 'Dammam' },
          { type: 'DROPOFF', address: 'Warehouse 8', city: 'Riyadh', contactPhone: '+966550001111' },
        ],
        attachmentReferences: JSON.stringify([
          { type: 'PICKUP', driverSignatureUri: 'data:image/png;base64,DRV_1' },
          { type: 'PROOF_OF_DELIVERY', signatureUri: 'data:image/png;base64,RCV_1' },
        ]),
      },
      null
    );

    assert.equal(state.serialNo, 'WB-7712');
    assert.equal(state.customer, 'Saudi Med Corp');
    assert.equal(state.origin, 'Port Gate 3, Dammam');
    assert.equal(state.destination, 'Warehouse 8, Riyadh');
    assert.equal(state.vehicleName, 'Volvo FH16');
    assert.equal(state.truckNo, 'KSA-991 (VH-12)');
    assert.equal(state.quantity, '12 Pallets');
    assert.equal(state.weight, '6,500 KG');
    assert.equal(state.receivedByName, 'Khalid');
    assert.equal(state.receivedByPhone, '+966550001111');
    assert.equal(state.outDateStr, '');
    assert.equal(state.outTimeStr, '');
    assert.equal(state.driverSignature, 'data:image/png;base64,DRV_1');
    assert.equal(state.receiverSignature, 'data:image/png;base64,RCV_1');
  });

  it('resolveOrderForWaybill returns freshest matching job and applies active task signature', () => {
    const staleOrder = { id: 'ord-1', trackingNumber: 'TRK-1', receiverSignature: null };
    const freshOrder = {
      id: 'ord-1',
      trackingNumber: 'TRK-1',
      receiver: 'Nasser',
      receiverSignature: null,
    };

    const resolved = waybillUtils.resolveOrderForWaybill(
      [freshOrder],
      { order: staleOrder },
      'ord-1',
      'data:image/png;base64,SIG_LIVE'
    );

    assert.equal(resolved?.receiver, 'Nasser');
    assert.equal(resolved?.receiverSignature, 'data:image/png;base64,SIG_LIVE');
    assert.equal(waybillUtils.resolveOrderForWaybill([], null), null);
  });
});
