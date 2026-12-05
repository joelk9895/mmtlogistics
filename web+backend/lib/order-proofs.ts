export interface ParsedOrderProofItem {
  id: string;
  taskType: 'PICKUP' | 'DROPOFF' | 'INTERMEDIATE' | 'OTHER';
  photoUrl: string | null;
  locationAddress: string | null;
  receiverName: string | null;
  notes: string | null;
  timestamp: string | null;
}

export interface ParsedOrderProofSummary {
  pickupProofs: ParsedOrderProofItem[];
  deliveryProofs: ParsedOrderProofItem[];
  otherProofs: ParsedOrderProofItem[];
  referenceUrls: string[];
  driverSignature: string | null;
  receiverSignature: string | null;
}

function normalizeOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isWebRenderableUrl(url: string | null): url is string {
  if (!url) {
    return false;
  }
  return (
    url.startsWith('/') ||
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:image/')
  );
}

function normalizeTaskType(value: unknown): ParsedOrderProofItem['taskType'] {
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

function extractProofPhotoUrl(record: Record<string, unknown>): string | null {
  const remoteUrl = normalizeOptionalString(record.photoUrl ?? record.imageUrl ?? record.url);
  if (isWebRenderableUrl(remoteUrl)) {
    return remoteUrl;
  }
  const fallbackUri = normalizeOptionalString(record.photoUri);
  return isWebRenderableUrl(fallbackUri) ? fallbackUri : null;
}

export function parseOrderAttachmentProofs(rawValue?: string | null): ParsedOrderProofSummary {
  const emptySummary: ParsedOrderProofSummary = {
    pickupProofs: [],
    deliveryProofs: [],
    otherProofs: [],
    referenceUrls: [],
    driverSignature: null,
    receiverSignature: null,
  };

  if (!rawValue || !rawValue.trim()) {
    return emptySummary;
  }

  const trimmed = rawValue.trim();

  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    if (isWebRenderableUrl(trimmed)) {
      emptySummary.referenceUrls.push(trimmed);
    }
    return emptySummary;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return emptySummary;
  }

  const entries = Array.isArray(parsed) ? parsed : [parsed];

  entries.forEach((entry, index) => {
    if (typeof entry === 'string') {
      const cleanedUrl = normalizeOptionalString(entry);
      if (isWebRenderableUrl(cleanedUrl)) {
        emptySummary.referenceUrls.push(cleanedUrl);
      }
      return;
    }

    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return;
    }

    const record = entry as Record<string, unknown>;
    const taskType = normalizeTaskType(record.taskType ?? record.type);
    const photoUrl = extractProofPhotoUrl(record);
    const receiverSig = normalizeOptionalString(
      record.signatureUri ?? record.signatureUrl ?? record.signature
    );
    const driverSig = normalizeOptionalString(
      record.driverSignatureUri ?? record.driverSignature
    );

    if (receiverSig) {
      emptySummary.receiverSignature = receiverSig;
    }
    if (driverSig) {
      emptySummary.driverSignature = driverSig;
    }

    if (!photoUrl) {
      return;
    }

    const proofItem: ParsedOrderProofItem = {
      id: normalizeOptionalString(record.id) || `proof-${index}`,
      taskType,
      photoUrl,
      locationAddress: normalizeOptionalString(record.locationAddress),
      receiverName: normalizeOptionalString(record.receiverName),
      notes: normalizeOptionalString(record.notes),
      timestamp: normalizeOptionalString(record.timestamp),
    };

    if (taskType === 'PICKUP') {
      emptySummary.pickupProofs.push(proofItem);
    } else if (taskType === 'DROPOFF') {
      emptySummary.deliveryProofs.push(proofItem);
    } else {
      emptySummary.otherProofs.push(proofItem);
    }
  });

  return emptySummary;
}
