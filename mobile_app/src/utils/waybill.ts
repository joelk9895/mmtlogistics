export interface WaybillLocationInput {
  type?: string | null;
  address?: string | null;
  city?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
}

export interface WaybillDriverInput {
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  iqamaNumber?: string | null;
  nationalIdNumber?: string | null;
  primaryVehicle?: WaybillVehicleInput | null;
}

export interface WaybillVehicleInput {
  make?: string | null;
  model?: string | null;
  licensePlate?: string | null;
  fleetNumber?: string | null;
}

export interface WaybillOrderInput {
  id?: string | null;
  trackingNumber?: string | null;
  waybillNumber?: string | null;
  createdAt?: string | null;
  actualPickup?: string | null;
  actualDelivery?: string | null;
  pickupLocation?: string | null;
  dropoffLocation?: string | null;
  externalVehicleNumber?: string | null;
  externalDriverName?: string | null;
  externalDriverPhone?: string | null;
  cargoDescription?: string | null;
  pallets?: number | null;
  weightKg?: number | null;
  requestedBy?: string | null;
  handledBy?: string | null;
  receiver?: string | null;
  notes?: string | null;
  attachmentReferences?: string | null;
  driverSignature?: string | null;
  receiverSignature?: string | null;
  locations?: WaybillLocationInput[] | null;
  driver?: WaybillDriverInput | null;
  vehicle?: WaybillVehicleInput | null;
  customer?: {
    companyName?: string | null;
  } | null;
}

export interface WaybillSheetState {
  serialNo: string;
  waybillDate: string;
  origin: string;
  destination: string;
  customer: string;
  deliveryAddress: string;
  vehicleName: string;
  idNumber: string;
  driverName: string;
  mobileNumber: string;
  truckNo: string;
  cargoDesc: string;
  quantity: string;
  weight: string;
  requestedByName: string;
  requestedByPhone: string;
  approvedByName: string;
  approvedByPhone: string;
  receivedByName: string;
  receivedByPhone: string;
  inDateStr: string;
  inTimeStr: string;
  outDateStr: string;
  outTimeStr: string;
  remarks: string;
  driverSignature: string | null;
  receiverSignature: string | null;
}

const DEFAULT_REQUESTED_BY_PHONE = '+966 11 200 4400';
const DEFAULT_APPROVED_BY_PHONE = '+966 50 619 0760';

function formatSlashDateWithSpaces(dateInput: Date): string {
  const day = String(dateInput.getDate()).padStart(2, '0');
  const month = String(dateInput.getMonth() + 1).padStart(2, '0');
  const year = dateInput.getFullYear();
  return `${day} / ${month} / ${year}`;
}

function formatCompactDate(isoValue?: string | null): string {
  if (!isoValue) {
    return '';
  }
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${parsed.getFullYear()}`;
}

function formatShortTime(isoValue?: string | null): string {
  if (!isoValue) {
    return '';
  }
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

function extractSignaturesFromAttachments(rawAttachments?: string | null): {
  driverSignature: string | null;
  receiverSignature: string | null;
} {
  if (!rawAttachments || typeof rawAttachments !== 'string') {
    return { driverSignature: null, receiverSignature: null };
  }

  try {
    const parsed = JSON.parse(rawAttachments);
    const entries = Array.isArray(parsed) ? [...parsed].reverse() : [parsed];
    let driverSignature: string | null = null;
    let receiverSignature: string | null = null;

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

    return { driverSignature, receiverSignature };
  } catch {
    return { driverSignature: null, receiverSignature: null };
  }
}

export function buildSampleWaybillState(referenceDate = new Date()): WaybillSheetState {
  return {
    serialNo: 'WB-102934',
    waybillDate: formatSlashDateWithSpaces(referenceDate),
    origin: 'Riyadh Logistics Depot, Al Sulay',
    destination: 'Jeddah Distribution Center',
    customer: 'Almarai Food Logistics Co.',
    deliveryAddress: 'Jeddah Distribution Center',
    vehicleName: 'Mercedes-Benz Actros 2645',
    idNumber: '2489110294',
    driverName: 'Mohammed Al-Qahtani',
    mobileNumber: '+966 50 123 4567',
    truckNo: 'ر ز س 2468 (VH-001)',
    cargoDesc: 'Chilled Dairy & Packaged Provisions. Controlled temperature at +4°C.',
    quantity: '24 Pallets',
    weight: '14,200 KG',
    requestedByName: 'Dispatch Operations',
    requestedByPhone: DEFAULT_REQUESTED_BY_PHONE,
    approvedByName: 'Operations Desk',
    approvedByPhone: DEFAULT_APPROVED_BY_PHONE,
    receivedByName: '',
    receivedByPhone: '',
    inDateStr: '',
    inTimeStr: '',
    outDateStr: '',
    outTimeStr: '',
    remarks: 'Goods verified and cleared for transit under Saudi Transport Authority regulations.',
    driverSignature: null,
    receiverSignature: null,
  };
}

export function buildWaybillStateFromOrder(
  order?: WaybillOrderInput | null,
  driver?: WaybillDriverInput | null
): WaybillSheetState {
  if (!order) {
    return buildSampleWaybillState();
  }

  const locations = order.locations || [];
  const pickupLocation = locations.find((loc) => loc.type === 'PICKUP') || locations[0];
  const dropoffLocation =
    [...locations].reverse().find((loc) => loc.type === 'DROPOFF') ||
    locations[locations.length - 1];

  const origin = pickupLocation
    ? [pickupLocation.address, pickupLocation.city].filter(Boolean).join(', ')
    : order.pickupLocation || 'Riyadh Hub';
  const destination = dropoffLocation
    ? [dropoffLocation.address, dropoffLocation.city].filter(Boolean).join(', ')
    : order.dropoffLocation || 'Jeddah Distribution';
  const deliveryAddress = dropoffLocation
    ? [dropoffLocation.address, dropoffLocation.city].filter(Boolean).join(', ')
    : destination;

  const resolvedVehicle = order.vehicle || driver?.primaryVehicle;
  const resolvedDriver = order.driver || driver;
  const orderDate = order.createdAt ? new Date(order.createdAt) : new Date();
  const safeOrderDate = Number.isNaN(orderDate.getTime()) ? new Date() : orderDate;

  const numericTracking = order.trackingNumber ? order.trackingNumber.replace(/[^0-9]/g, '') : '';
  const serialNo = order.waybillNumber || (numericTracking ? `WB-${numericTracking}` : 'WB-8841');

  const attachmentSignatures = extractSignaturesFromAttachments(order.attachmentReferences);
  const vehicleLabel = resolvedVehicle
    ? `${resolvedVehicle.make || ''} ${resolvedVehicle.model || ''}`.trim()
    : order.externalVehicleNumber || '';
  const driverFullName = resolvedDriver
    ? `${resolvedDriver.firstName || ''} ${resolvedDriver.lastName || ''}`.trim()
    : order.externalDriverName || '';
  const truckLabel = resolvedVehicle
    ? [resolvedVehicle.licensePlate, resolvedVehicle.fleetNumber ? `(${resolvedVehicle.fleetNumber})` : '']
        .filter(Boolean)
        .join(' ')
    : order.externalVehicleNumber || '';

  return {
    serialNo,
    waybillDate: formatSlashDateWithSpaces(safeOrderDate),
    origin,
    destination,
    customer: order.customer?.companyName || 'General Freight',
    deliveryAddress,
    vehicleName: vehicleLabel || 'Fleet Vehicle',
    idNumber: resolvedDriver?.iqamaNumber || resolvedDriver?.nationalIdNumber || '—',
    driverName: driverFullName || 'Assigned Driver',
    mobileNumber: resolvedDriver?.phone || order.externalDriverPhone || '—',
    truckNo: truckLabel || '—',
    cargoDesc: order.cargoDescription || 'Chilled & Packaged Food Logistics. Handle with care.',
    quantity: order.pallets ? `${order.pallets} Pallets` : 'Standard Load',
    weight: order.weightKg ? `${order.weightKg.toLocaleString()} KG` : '—',
    requestedByName: order.requestedBy || 'Logistics Coordinator',
    requestedByPhone: DEFAULT_REQUESTED_BY_PHONE,
    approvedByName: order.handledBy || 'Operations Desk',
    approvedByPhone: DEFAULT_APPROVED_BY_PHONE,
    receivedByName: order.receiver || dropoffLocation?.contactName || '',
    receivedByPhone: dropoffLocation?.contactPhone || '',
    inDateStr: formatCompactDate(order.actualPickup),
    inTimeStr: formatShortTime(order.actualPickup),
    outDateStr: formatCompactDate(order.actualDelivery),
    outTimeStr: formatShortTime(order.actualDelivery),
    remarks:
      order.notes ||
      'All goods inspected and dispatched according to Saudi Transport Authority (TGA) standards.',
    driverSignature: order.driverSignature || attachmentSignatures.driverSignature,
    receiverSignature: order.receiverSignature || attachmentSignatures.receiverSignature,
  };
}

export function resolveOrderForWaybill(
  jobs: ReadonlyArray<WaybillOrderInput>,
  taskOrOrder?: (WaybillOrderInput & { order?: WaybillOrderInput | null }) | null,
  activeTaskOrderId?: string | null,
  podSignatureUri?: string | null
): WaybillOrderInput | null {
  const baseOrder = taskOrOrder?.order || taskOrOrder || null;
  if (!baseOrder) {
    return null;
  }

  const freshestMatch = baseOrder.id
    ? jobs.find((job) => job.id === baseOrder.id) || baseOrder
    : baseOrder;

  if (
    podSignatureUri &&
    activeTaskOrderId &&
    freshestMatch.id === activeTaskOrderId &&
    !freshestMatch.receiverSignature
  ) {
    return {
      ...freshestMatch,
      receiverSignature: podSignatureUri,
    };
  }

  return freshestMatch;
}
