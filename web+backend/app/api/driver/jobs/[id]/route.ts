import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/session';
import {
  buildDriverCacheTag,
  CACHE_TAG_CUSTOMERS,
  CACHE_TAG_DRIVERS,
  CACHE_TAG_DRIVER_ALL,
  CACHE_TAG_ORDERS,
  CACHE_TAG_STATS,
  CACHE_TAG_VENDORS,
  invalidateApiCacheTags,
} from '@/lib/api-cache';
import { ADMIN_DISPATCHER_ROLES, OPERATIONAL_ROLES, isRoleAuthorized } from '@/lib/auth-policy';

async function resolveDriverIdForSession(
  userId: string,
  sessionDriverId?: string
): Promise<string | null> {
  if (sessionDriverId) {
    return sessionDriverId;
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { driverId: true },
  });
  return user?.driverId || null;
}

function parseExistingAttachments(rawValue?: string | null): unknown[] {
  if (!rawValue) {
    return [];
  }
  try {
    const parsed = JSON.parse(rawValue);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [rawValue];
  }
}

function buildUpdatedAttachmentReferences(
  existingRaw: string | null,
  body: Record<string, unknown>
): string | undefined {
  const hasAttachments = body.attachmentReferences !== undefined;
  const receiverSignature =
    typeof body.receiverSignature === 'string' && body.receiverSignature.trim()
      ? body.receiverSignature.trim()
      : null;
  const driverSignature =
    typeof body.driverSignature === 'string' && body.driverSignature.trim()
      ? body.driverSignature.trim()
      : null;

  if (!hasAttachments && !receiverSignature && !driverSignature) {
    return undefined;
  }

  const nextAttachments = parseExistingAttachments(existingRaw);

  if (hasAttachments) {
    const incomingRaw = body.attachmentReferences;
    try {
      const parsedNew =
        typeof incomingRaw === 'string' ? JSON.parse(incomingRaw) : incomingRaw;
      if (Array.isArray(parsedNew)) {
        nextAttachments.push(...parsedNew);
      } else if (parsedNew !== undefined && parsedNew !== null) {
        nextAttachments.push(parsedNew);
      }
    } catch {
      nextAttachments.push(incomingRaw);
    }
  }

  if (receiverSignature || driverSignature) {
    const lastEntry = nextAttachments[nextAttachments.length - 1];
    const hasRecentObjectEntry =
      hasAttachments && lastEntry && typeof lastEntry === 'object' && !Array.isArray(lastEntry);

    if (hasRecentObjectEntry) {
      const targetRecord = lastEntry as Record<string, unknown>;
      if (receiverSignature && !targetRecord.signatureUri) {
        targetRecord.signatureUri = receiverSignature;
      }
      if (driverSignature && !targetRecord.driverSignatureUri) {
        targetRecord.driverSignatureUri = driverSignature;
      }
    } else {
      const signatureRecord: Record<string, string> = {
        type: 'SIGNATURE',
        timestamp: new Date().toISOString(),
      };
      if (receiverSignature) {
        signatureRecord.signatureUri = receiverSignature;
      }
      if (driverSignature) {
        signatureRecord.driverSignatureUri = driverSignature;
      }
      nextAttachments.push(signatureRecord);
    }
  }

  return JSON.stringify(nextAttachments);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isRoleAuthorized(session.role, OPERATIONAL_ROLES)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;
    const body = (await request.json()) as Record<string, unknown>;

    const order = await prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const resolvedDriverId = await resolveDriverIdForSession(session.userId, session.driverId);
    const isAdminOrDispatcher = isRoleAuthorized(session.role, ADMIN_DISPATCHER_ROLES);
    if (!isAdminOrDispatcher && (!resolvedDriverId || order.assignedDriverId !== resolvedDriverId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const isCompletingPickup = body.actualPickup || (body.status === 'IN_TRANSIT' && !order.actualPickup);
    if (
      isCompletingPickup &&
      typeof body.driverLatitude === 'number' &&
      typeof body.driverLongitude === 'number'
    ) {
      const driverLat = body.driverLatitude;
      const driverLon = body.driverLongitude;
      const pickupStop = await prisma.orderLocation.findFirst({
        where: {
          orderId: id,
          OR: [{ type: 'PICKUP' }, { sequence: 0 }],
          latitude: { not: null },
          longitude: { not: null },
        },
      });

      if (pickupStop && pickupStop.latitude && pickupStop.longitude) {
        const earthRadiusKm = 6371;
        const dLat = ((pickupStop.latitude - driverLat) * Math.PI) / 180;
        const dLon = ((pickupStop.longitude - driverLon) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos((driverLat * Math.PI) / 180) *
            Math.cos((pickupStop.latitude * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distanceKm = earthRadiusKm * c;

        if (distanceKm > 1.0) {
          return NextResponse.json(
            {
              error: `Pickup Location Verification Failed: You are ${distanceKm.toFixed(2)} km away from the pickup location. You must be within a 1km radius buffer to complete pickup.`,
              distanceKm,
              requiredRadiusKm: 1.0,
            },
            { status: 400 }
          );
        }
      }
    }

    const dataToUpdate: Record<string, unknown> = {};
    if (typeof body.status === 'string' && body.status) dataToUpdate.status = body.status;
    if (body.notes !== undefined) dataToUpdate.notes = body.notes;
    if (body.podStatus !== undefined) dataToUpdate.podStatus = body.podStatus;
    if (body.deliveryStatus !== undefined) dataToUpdate.deliveryStatus = body.deliveryStatus;
    if (body.receiver !== undefined) dataToUpdate.receiver = body.receiver;
    if (body.actualPickup !== undefined) {
      dataToUpdate.actualPickup =
        typeof body.actualPickup === 'string' && body.actualPickup ? new Date(body.actualPickup) : null;
    } else if (body.status === 'IN_TRANSIT' && !order.actualPickup) {
      dataToUpdate.actualPickup = new Date();
    }

    if (body.actualDelivery !== undefined) {
      dataToUpdate.actualDelivery =
        typeof body.actualDelivery === 'string' && body.actualDelivery
          ? new Date(body.actualDelivery)
          : null;
    } else if (body.status === 'DELIVERED' && !order.actualDelivery) {
      dataToUpdate.actualDelivery = new Date();
      if (!body.podStatus) dataToUpdate.podStatus = 'DELIVERED';
      if (!body.deliveryStatus) dataToUpdate.deliveryStatus = 'DELIVERED';
    }

    if (body.unloadingFinishedAt !== undefined) {
      dataToUpdate.unloadingFinishedAt =
        typeof body.unloadingFinishedAt === 'string' && body.unloadingFinishedAt
          ? new Date(body.unloadingFinishedAt)
          : null;
    }

    const nextAttachmentReferences = buildUpdatedAttachmentReferences(
      order.attachmentReferences,
      body
    );
    if (nextAttachmentReferences !== undefined) {
      dataToUpdate.attachmentReferences = nextAttachmentReferences;
    }

    if (typeof body.completedLocationId === 'string' && body.completedLocationId) {
      await prisma.orderLocation.updateMany({
        where: { id: body.completedLocationId, orderId: id },
        data: {
          actualDate: new Date(),
          notes: typeof body.locationNotes === 'string' ? body.locationNotes : undefined,
        },
      });
    }

    const updated = await prisma.order.update({
      where: { id },
      data: dataToUpdate,
      include: {
        customer: true,
        locations: { orderBy: { sequence: 'asc' } },
      },
    });

    const tags = [
      CACHE_TAG_ORDERS,
      CACHE_TAG_STATS,
      CACHE_TAG_DRIVERS,
      CACHE_TAG_CUSTOMERS,
      CACHE_TAG_VENDORS,
      CACHE_TAG_DRIVER_ALL,
    ];
    if (order.assignedDriverId) {
      tags.push(buildDriverCacheTag(order.assignedDriverId));
    }
    invalidateApiCacheTags(tags);

    return NextResponse.json({ success: true, order: updated });
  } catch (error) {
    console.error('Failed to update driver job:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
