import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrderLike, WaybillData } from '@/lib/waybill';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  jsx: true,
  alias: {
    '@': webRoot,
  },
});

const {
  extractSignatureSrc,
  formatWaybillDataFromOrder,
  SAMPLE_WAYBILL_DATA,
} = jiti(path.join(webRoot, 'lib/waybill.ts')) as typeof import('@/lib/waybill');

const waybillDocModule = jiti(path.join(webRoot, 'components/WaybillDocument.tsx'));
const WaybillDocument = waybillDocModule.default as React.ComponentType<{
  data: WaybillData;
  className?: string;
  hidePrintControls?: boolean;
  autoPrint?: boolean;
  onPrint?: () => void;
}>;

describe('WaybillDocument re-exports', () => {
  it('re-exports lib/waybill helpers and sample data', () => {
    assert.equal(typeof waybillDocModule.extractSignatureSrc, 'function');
    assert.equal(typeof waybillDocModule.formatWaybillDataFromOrder, 'function');
    assert.equal(
      waybillDocModule.extractSignatureSrc(JSON.stringify({ png: 'data:image/png;base64,TEST' })),
      'data:image/png;base64,TEST'
    );
    assert.deepEqual(waybillDocModule.SAMPLE_WAYBILL_DATA, SAMPLE_WAYBILL_DATA);
  });
});

describe('extractSignatureSrc', () => {
  it('returns undefined for null, undefined, or empty string', () => {
    assert.equal(extractSignatureSrc(undefined), undefined);
    assert.equal(extractSignatureSrc(null), undefined);
    assert.equal(extractSignatureSrc(''), undefined);
  });

  it('returns raw image URLs or data URIs directly', () => {
    const pngDataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    const httpUrl = 'https://cdn.example.com/sig.png';
    assert.equal(extractSignatureSrc(pngDataUrl), pngDataUrl);
    assert.equal(extractSignatureSrc(httpUrl), httpUrl);
  });

  it('extracts png first from JSON signature payload', () => {
    const payload = JSON.stringify({
      paths: [[{ x: 0, y: 0 }, { x: 10, y: 10 }]],
      width: 100,
      height: 40,
      png: 'data:image/png;base64,AAA',
      svg: 'data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E',
      dataUrl: 'data:image/png;base64,FALLBACK',
    });
    assert.equal(extractSignatureSrc(payload), 'data:image/png;base64,AAA');
  });

  it('falls back to svg when png is empty (native capture)', () => {
    const svgUri = 'data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E';
    const payload = JSON.stringify({
      paths: [[{ x: 1, y: 2 }]],
      png: '',
      svg: svgUri,
      dataUrl: svgUri,
    });
    assert.equal(extractSignatureSrc(payload), svgUri);
  });

  it('falls back to dataUrl when png and svg are absent', () => {
    const payload = JSON.stringify({
      png: '',
      dataUrl: 'data:image/png;base64,ONLY_DATA_URL',
    });
    assert.equal(extractSignatureSrc(payload), 'data:image/png;base64,ONLY_DATA_URL');
  });

  it('returns undefined when JSON payload has no usable image fields', () => {
    const payload = JSON.stringify({ png: '', svg: '', dataUrl: '' });
    assert.equal(extractSignatureSrc(payload), undefined);
  });

  it('returns original string if signature looks like JSON but fails to parse', () => {
    const malformed = '{"png": "broken';
    assert.equal(extractSignatureSrc(malformed), malformed);
  });
});

describe('formatWaybillDataFromOrder', () => {
  it('returns SAMPLE_WAYBILL_DATA when order is null or undefined', () => {
    assert.deepEqual(formatWaybillDataFromOrder(null), SAMPLE_WAYBILL_DATA);
    assert.deepEqual(formatWaybillDataFromOrder(undefined), SAMPLE_WAYBILL_DATA);
  });

  it('formats complete order with locations, driver, vehicle, customer, and timestamps', () => {
    const order: OrderLike = {
      id: 'ord-123',
      trackingNumber: 'TRK-9001',
      waybillNumber: 'WB-5555',
      createdAt: '2026-11-24T08:00:00.000Z',
      actualPickup: '2026-11-24T09:30:00.000Z',
      actualDelivery: '2026-11-24T14:45:00.000Z',
      cargoDescription: 'Frozen Poultry',
      pallets: 18,
      weightKg: 9500,
      requestedBy: 'Sami',
      handledBy: 'Nasser',
      receiver: 'Khalid',
      notes: 'Keep at -18C',
      status: 'DELIVERED',
      customer: { companyName: 'Al-Watania Poultry' },
      driver: {
        firstName: 'Fahad',
        lastName: 'Al-Otaibi',
        phone: '+966 50 111 2222',
        iqamaNumber: '2999888777',
      },
      vehicle: {
        make: 'Volvo',
        model: 'FH16',
        licensePlate: 'ABC 1234',
        fleetNumber: 'FL-09',
      },
      locations: [
        { type: 'PICKUP', address: 'Al-Qassim Plant', city: 'Buraidah' },
        { type: 'INTERMEDIATE', address: 'Rest Stop', city: 'Al-Majmaah' },
        {
          type: 'DROPOFF',
          address: 'Jeddah Cold Store',
          city: 'Jeddah',
          contactName: 'Backup Receiver',
          contactPhone: '+966 55 333 4444',
        },
      ],
    };

    const res = formatWaybillDataFromOrder(order);

    assert.equal(res.orderId, 'ord-123');
    assert.equal(res.trackingNumber, 'TRK-9001');
    assert.equal(res.waybillNumber, 'WB-5555');
    assert.equal(res.origin, 'Al-Qassim Plant, Buraidah');
    assert.equal(res.destination, 'Jeddah Cold Store, Jeddah');
    assert.equal(res.deliveryAddress, 'Jeddah Cold Store, Jeddah');
    assert.equal(res.customer, 'Al-Watania Poultry');
    assert.equal(res.vehicle, 'Volvo FH16');
    assert.equal(res.vehiclePlate, 'ABC 1234');
    assert.equal(res.truckNo, 'ABC 1234 (FL-09)');
    assert.equal(res.driverName, 'Fahad Al-Otaibi');
    assert.equal(res.driverPhone, '+966 50 111 2222');
    assert.equal(res.driverIdNumber, '2999888777');
    assert.equal(res.cargoDescription, 'Frozen Poultry');
    assert.equal(res.quantity, '18 Pallets');
    assert.equal(res.weight, `${(9500).toLocaleString()} KG`);
    assert.equal(res.requestedBy, 'Sami');
    assert.equal(res.approvedBy, 'Nasser');
    assert.equal(res.receivedBy, 'Khalid');
    assert.equal(res.receivedByPhone, '+966 55 333 4444');
    assert.equal(res.remarks, 'Keep at -18C');
    assert.equal(res.isDelivered, true);
    assert.ok(res.inDate && res.inDate.length > 0);
    assert.ok(res.inTime && res.inTime.length > 0);
    assert.ok(res.outDate && res.outDate.length > 0);
    assert.ok(res.outTime && res.outTime.length > 0);
  });

  it('derives waybillNumber from trackingNumber digits when waybillNumber is omitted', () => {
    const res = formatWaybillDataFromOrder({ trackingNumber: 'TRK-MMT-4242' });
    assert.equal(res.waybillNumber, 'WB-4242');

    const resNoTracking = formatWaybillDataFromOrder({});
    assert.equal(resNoTracking.waybillNumber, 'WB-8841');
  });

  it('uses external driver/vehicle fallbacks and nationalIdNumber when relations are missing', () => {
    const res = formatWaybillDataFromOrder({
      pickupLocation: 'Dammam Port',
      dropoffLocation: 'Riyadh Dry Port',
      externalVehicleNumber: 'EXT-7788',
      externalDriverName: 'Omar Hassan',
      externalDriverPhone: '+966 54 000 1111',
      status: 'IN_TRANSIT',
    });

    assert.equal(res.origin, 'Dammam Port');
    assert.equal(res.destination, 'Riyadh Dry Port');
    assert.equal(res.vehicle, 'EXT-7788');
    assert.equal(res.vehiclePlate, 'EXT-7788');
    assert.equal(res.driverName, 'Omar Hassan');
    assert.equal(res.driverPhone, '+966 54 000 1111');
    assert.equal(res.isDelivered, false);
    assert.equal(res.inDate, '');
    assert.equal(res.outDate, '');

    const resNationalId = formatWaybillDataFromOrder({
      driver: { firstName: 'Ali', lastName: 'Saleh', nationalIdNumber: '1010101010' },
    });
    assert.equal(resNationalId.driverIdNumber, '1010101010');
  });

  it('extracts driver and receiver signatures from attachmentReferences JSON or direct fields', () => {
    const fromAttachments = formatWaybillDataFromOrder({
      attachmentReferences: JSON.stringify({
        signatureUri: 'data:image/png;base64,RCV_FROM_JSON',
        driverSignatureUri: 'data:image/png;base64,DRV_FROM_JSON',
      }),
      receiverSignature: 'data:image/png;base64,RCV_DIRECT',
    });
    assert.equal(fromAttachments.receiverSignature, 'data:image/png;base64,RCV_FROM_JSON');
    assert.equal(fromAttachments.driverSignature, 'data:image/png;base64,DRV_FROM_JSON');

    const fromDirect = formatWaybillDataFromOrder({
      attachmentReferences: 'not-json',
      receiverSignature: 'data:image/png;base64,RCV_DIRECT',
      driverSignature: 'data:image/png;base64,DRV_DIRECT',
    });
    assert.equal(fromDirect.receiverSignature, 'data:image/png;base64,RCV_DIRECT');
    assert.equal(fromDirect.driverSignature, 'data:image/png;base64,DRV_DIRECT');

    const fromArrayAttachments = formatWaybillDataFromOrder({
      attachmentReferences: JSON.stringify([
        { driverSignatureUri: 'data:image/png;base64,ARRAY_DRV' },
        { signatureUri: 'data:image/png;base64,ARRAY_RCV' },
      ]),
    });
    assert.equal(fromArrayAttachments.driverSignature, 'data:image/png;base64,ARRAY_DRV');
    assert.equal(fromArrayAttachments.receiverSignature, 'data:image/png;base64,ARRAY_RCV');
  });
});

describe('WaybillDocument component rendering', () => {
  it('renders sample waybill data with print controls by default', () => {
    const html = renderToStaticMarkup(
      React.createElement(WaybillDocument, { data: SAMPLE_WAYBILL_DATA })
    );

    assert.match(html, /MAALAM AL MUDUN/);
    assert.match(html, /WB-102934/);
    assert.match(html, /Riyadh Logistics Depot, Al Sulay/);
    assert.match(html, /Jeddah Distribution Center, Al Khumrah/);
    assert.match(html, /Print \/ Save PDF \(A4\)/);
    assert.match(html, /✓ Mohammed/);
    assert.match(html, /✓ Received in Good Condition/);
  });

  it('hides print controls when hidePrintControls is true and applies custom className', () => {
    const html = renderToStaticMarkup(
      React.createElement(WaybillDocument, {
        data: SAMPLE_WAYBILL_DATA,
        hidePrintControls: true,
        className: 'custom-waybill-class',
      })
    );

    assert.doesNotMatch(html, /Print \/ Save PDF \(A4\)/);
    assert.match(html, /custom-waybill-class/);
  });

  it('renders signature <img> elements when driverSignature and receiverSignature are provided', () => {
    const driverSigJson = JSON.stringify({
      png: 'data:image/png;base64,DRIVER_SIG_PNG',
    });
    const receiverSigJson = JSON.stringify({
      png: '',
      svg: 'data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E',
    });

    const html = renderToStaticMarkup(
      React.createElement(WaybillDocument, {
        data: {
          ...SAMPLE_WAYBILL_DATA,
          isDelivered: false,
          driverSignature: driverSigJson,
          receiverSignature: receiverSigJson,
        },
      })
    );

    assert.match(html, /alt="Driver Signature"/);
    assert.match(html, /src="data:image\/png;base64,DRIVER_SIG_PNG"/);
    assert.match(html, /alt="Receiver Signature"/);
    assert.match(html, /src="data:image\/svg\+xml;utf8,%3Csvg%3E%3C\/svg%3E"/);
    assert.doesNotMatch(html, /✓ Received in Good Condition/);
  });
});
