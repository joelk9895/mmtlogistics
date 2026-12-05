export interface WaybillData {
  orderId?: string;
  trackingNumber?: string;
  waybillNumber?: string;
  date?: string;
  origin?: string;
  destination?: string;
  customer?: string;
  deliveryAddress?: string;
  vehicle?: string;
  vehiclePlate?: string;
  driverIdNumber?: string;
  driverName?: string;
  driverPhone?: string;
  truckNo?: string;
  cargoDescription?: string;
  quantity?: string;
  weight?: string;
  requestedBy?: string;
  requestedByPhone?: string;
  approvedBy?: string;
  approvedByPhone?: string;
  receivedBy?: string;
  receivedByPhone?: string;
  inDate?: string;
  inTime?: string;
  outDate?: string;
  outTime?: string;
  remarks?: string;
  isDelivered?: boolean;
  driverSignature?: string;
  receiverSignature?: string;
}

export function extractSignatureSrc(sig?: string | null): string | undefined {
  if (!sig) return undefined;
  if (sig.startsWith('{') || sig.includes('"png"') || sig.includes('"svg"')) {
    try {
      const parsed = JSON.parse(sig);
      return parsed.png || parsed.svg || parsed.dataUrl || undefined;
    } catch {
      return sig;
    }
  }
  return sig;
}

export interface OrderLocationLike {
  type?: string | null;
  address?: string | null;
  city?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  [key: string]: unknown;
}

export interface OrderLike {
  id?: string | null;
  trackingNumber?: string | null;
  waybillNumber?: string | null;
  createdAt?: string | Date | null;
  actualPickup?: string | Date | null;
  actualDelivery?: string | Date | null;
  pickupLocation?: string | null;
  dropoffLocation?: string | null;
  externalVehicleNumber?: string | null;
  externalDriverName?: string | null;
  externalDriverPhone?: string | null;
  cargoDescription?: string | null;
  pallets?: number | string | null;
  weightKg?: number | string | null;
  requestedBy?: string | null;
  handledBy?: string | null;
  receiver?: string | null;
  notes?: string | null;
  status?: string | null;
  locations?: OrderLocationLike[] | null;
  driver?: {
    firstName?: string | null;
    lastName?: string | null;
    phone?: string | null;
    iqamaNumber?: string | null;
    nationalIdNumber?: string | null;
    [key: string]: unknown;
  } | null;
  vehicle?: {
    make?: string | null;
    model?: string | null;
    licensePlate?: string | null;
    fleetNumber?: string | null;
    [key: string]: unknown;
  } | null;
  customer?: {
    companyName?: string | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export const SAMPLE_WAYBILL_DATA: WaybillData = {
  trackingNumber: 'TRK-MMT-8841',
  waybillNumber: 'WB-102934',
  date: '24 / 11 / 2026',
  origin: 'Riyadh Logistics Depot, Al Sulay',
  destination: 'Jeddah Distribution Center, Al Khumrah',
  customer: 'Almarai Food Logistics Co.',
  deliveryAddress: 'Warehouse 14, Al Khumrah Logistics Park, Jeddah',
  vehicle: 'Mercedes-Benz Actros 2645',
  driverIdNumber: '2489110294',
  driverName: 'Mohammed Al-Qahtani',
  driverPhone: '+966 50 123 4567',
  truckNo: 'ر ز س 2468 (VH-001)',
  cargoDescription: 'Chilled Dairy & Packaged Provisions. Controlled temperature at +4°C. Handle with care.',
  quantity: '24 Pallets',
  weight: '14,200 KG',
  requestedBy: 'Dispatch Desk',
  requestedByPhone: '+966 11 200 4400',
  approvedBy: 'Fleet Operations',
  approvedByPhone: '+966 50 619 0760',
  receivedBy: 'Tariq Mansoor',
  receivedByPhone: '+966 55 987 6543',
  inDate: '24/11/2026',
  inTime: '08:30 AM',
  outDate: '24/11/2026',
  outTime: '02:45 PM',
  remarks: 'Goods inspected and dispatched according to Saudi Transport Authority (TGA) standards.',
  isDelivered: true,
};

function extractSignaturesFromAttachments(rawAttachments: unknown): {
  receiverSignature?: string;
  driverSignature?: string;
} {
  if (!rawAttachments || typeof rawAttachments !== 'string') {
    return {};
  }

  try {
    const parsed = JSON.parse(rawAttachments);
    const entries = Array.isArray(parsed) ? [...parsed].reverse() : [parsed];
    let receiverSignature: string | undefined;
    let driverSignature: string | undefined;

    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const record = entry as Record<string, unknown>;
      if (!receiverSignature) {
        const candidate = record.signatureUri ?? record.signatureUrl ?? record.signature;
        if (typeof candidate === 'string' && candidate.trim()) {
          receiverSignature = candidate;
        }
      }
      if (!driverSignature) {
        const candidate = record.driverSignatureUri ?? record.driverSignature;
        if (typeof candidate === 'string' && candidate.trim()) {
          driverSignature = candidate;
        }
      }
    }

    return { receiverSignature, driverSignature };
  } catch {
    return {};
  }
}

export function formatWaybillDataFromOrder(order?: OrderLike | null): WaybillData {
  if (!order) return SAMPLE_WAYBILL_DATA;

  const locations = order.locations || [];
  const pickupLoc = locations.find((l) => l.type === 'PICKUP') || locations[0];
  const dropoffLoc = [...locations].reverse().find((l) => l.type === 'DROPOFF') || locations[locations.length - 1];

  const origin = pickupLoc ? [pickupLoc.address, pickupLoc.city].filter(Boolean).join(', ') : order.pickupLocation || 'Riyadh Hub';
  const destination = dropoffLoc ? [dropoffLoc.address, dropoffLoc.city].filter(Boolean).join(', ') : order.dropoffLocation || 'Jeddah Distribution';
  const deliveryAddress = dropoffLoc ? [dropoffLoc.address, dropoffLoc.city].filter(Boolean).join(', ') : destination;

  const driver = order.driver;
  const vehicle = order.vehicle;
  const customer = order.customer;

  const orderDate = order.createdAt ? new Date(order.createdAt) : new Date();
  const formattedDate = `${String(orderDate.getDate()).padStart(2, '0')} / ${String(orderDate.getMonth() + 1).padStart(2, '0')} / ${orderDate.getFullYear()}`;

  const pickupTime = order.actualPickup ? new Date(order.actualPickup) : null;
  const deliveryTime = order.actualDelivery ? new Date(order.actualDelivery) : null;

  const inDate = pickupTime ? `${String(pickupTime.getDate()).padStart(2, '0')}/${String(pickupTime.getMonth() + 1).padStart(2, '0')}/${pickupTime.getFullYear()}` : '';
  const inTime = pickupTime ? pickupTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '';

  const outDate = deliveryTime ? `${String(deliveryTime.getDate()).padStart(2, '0')}/${String(deliveryTime.getMonth() + 1).padStart(2, '0')}/${deliveryTime.getFullYear()}` : '';
  const outTime = deliveryTime ? deliveryTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '';

  const attachmentSignatures = extractSignaturesFromAttachments(order.attachmentReferences);
  let receiverSignature = attachmentSignatures.receiverSignature;
  let driverSignature = attachmentSignatures.driverSignature;

  if (!receiverSignature && typeof order.receiverSignature === 'string') {
    receiverSignature = order.receiverSignature;
  }
  if (!driverSignature && typeof order.driverSignature === 'string') {
    driverSignature = order.driverSignature;
  }

  return {
    orderId: order.id || undefined,
    trackingNumber: order.trackingNumber || '',
    waybillNumber: order.waybillNumber || `WB-${order.trackingNumber ? order.trackingNumber.replace(/[^0-9]/g, '') : '8841'}`,
    date: formattedDate,
    origin,
    destination,
    customer: customer?.companyName || 'General Freight',
    deliveryAddress,
    vehicle: vehicle ? `${vehicle.make || ''} ${vehicle.model || ''}`.trim() : (order.externalVehicleNumber || 'Mercedes-Benz Actros 2645'),
    vehiclePlate: vehicle?.licensePlate || order.externalVehicleNumber || '',
    driverIdNumber: driver?.iqamaNumber || driver?.nationalIdNumber || '2489110294',
    driverName: driver ? `${driver.firstName} ${driver.lastName}`.trim() : (order.externalDriverName || 'Mohammed Al-Qahtani'),
    driverPhone: driver?.phone || order.externalDriverPhone || '+966 50 123 4567',
    truckNo: [vehicle?.licensePlate, vehicle?.fleetNumber ? `(${vehicle.fleetNumber})` : ''].filter(Boolean).join(' ') || 'ر ز س 2468',
    cargoDescription: order.cargoDescription || 'Chilled & Packaged Food Logistics. Handle with care.',
    quantity: order.pallets ? `${order.pallets} Pallets` : '24 Pallets',
    weight: order.weightKg ? `${order.weightKg.toLocaleString()} KG` : '14,200 KG',
    requestedBy: order.requestedBy || 'Logistics Coordinator',
    requestedByPhone: '+966 11 200 4400',
    approvedBy: order.handledBy || 'Operations Desk',
    approvedByPhone: '+966 50 619 0760',
    receivedBy: order.receiver || dropoffLoc?.contactName || '',
    receivedByPhone: dropoffLoc?.contactPhone || '',
    inDate,
    inTime,
    outDate,
    outTime,
    remarks: order.notes || 'All goods inspected and dispatched according to Saudi Transport Authority (TGA) standards.',
    isDelivered: order.status === 'DELIVERED',
    driverSignature,
    receiverSignature,
  };
}

