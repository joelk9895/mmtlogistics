export interface MobileOrderProofItem {
  id: string;
  taskType: 'PICKUP' | 'DROPOFF' | 'INTERMEDIATE' | 'OTHER';
  photoUrl: string | null;
  locationAddress: string | null;
  receiverName: string | null;
  notes: string | null;
  timestamp: string | null;
}

export interface MobileOrderProofSummary {
  pickupProofs: MobileOrderProofItem[];
  deliveryProofs: MobileOrderProofItem[];
  otherProofs: MobileOrderProofItem[];
  driverSignature: string | null;
  receiverSignature: string | null;
}

function normalizeText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeTaskType(value: unknown): MobileOrderProofItem['taskType'] {
  if (typeof value !== 'string') {
    return 'OTHER';
  }
  const normalized = value.trim().toUpperCase();
  if (normalized === 'PICKUP') {
    return 'PICKUP';
  }
  if (normalized === 'DROPOFF' || normalized === 'DELIVERY' || normalized === 'POD') {
    return 'DROPOFF';
  }
  if (normalized === 'INTERMEDIATE') {
    return 'INTERMEDIATE';
  }
  return 'OTHER';
}

export function extractMobileOrderProofs(rawValue?: string | null): MobileOrderProofSummary {
  const summary: MobileOrderProofSummary = {
    pickupProofs: [],
    deliveryProofs: [],
    otherProofs: [],
    driverSignature: null,
    receiverSignature: null,
  };

  if (!rawValue || !rawValue.trim()) {
    return summary;
  }

  const trimmed = rawValue.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return summary;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return summary;
  }

  const entries = Array.isArray(parsed) ? parsed : [parsed];

  entries.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return;
    }

    const record = entry as Record<string, unknown>;
    const taskType = normalizeTaskType(record.taskType ?? record.type);
    const photoUrl = normalizeText(record.photoUrl ?? record.photoUri ?? record.imageUrl ?? record.url);
    const receiverSignature = normalizeText(
      record.signatureUri ?? record.signatureUrl ?? record.signature
    );
    const driverSignature = normalizeText(record.driverSignatureUri ?? record.driverSignature);

    if (receiverSignature) {
      summary.receiverSignature = receiverSignature;
    }
    if (driverSignature) {
      summary.driverSignature = driverSignature;
    }

    if (!photoUrl) {
      return;
    }

    const item: MobileOrderProofItem = {
      id: normalizeText(record.id) || `proof-${index}`,
      taskType,
      photoUrl,
      locationAddress: normalizeText(record.locationAddress),
      receiverName: normalizeText(record.receiverName),
      notes: normalizeText(record.notes),
      timestamp: normalizeText(record.timestamp),
    };

    if (taskType === 'PICKUP') {
      summary.pickupProofs.push(item);
    } else if (taskType === 'DROPOFF') {
      summary.deliveryProofs.push(item);
    } else {
      summary.otherProofs.push(item);
    }
  });

  return summary;
}

export function hasAnyOrderProofPhotos(rawValue?: string | null): boolean {
  const proofs = extractMobileOrderProofs(rawValue);
  return (
    proofs.pickupProofs.length > 0 ||
    proofs.deliveryProofs.length > 0 ||
    proofs.otherProofs.length > 0
  );
}
