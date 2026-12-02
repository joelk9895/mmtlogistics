import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const { locationState } = mobileJiti('expo-location') as typeof import('./mocks/expo-location');
const {
  PICKUP_GEOFENCE_RADIUS_KM,
  calculateDistanceKm,
  formatDistance,
  verifyLocationWithinBuffer,
} = mobileJiti(path.join(mobileRoot, 'src/utils/geo.ts')) as typeof import('../src/utils/geo');

describe('utils/geo: calculateDistanceKm & formatDistance', () => {
  it('returns 0 for identical coordinates', () => {
    assert.equal(calculateDistanceKm(24.7136, 46.6753, 24.7136, 46.6753), 0);
  });

  it('computes accurate great-circle distance between Riyadh and Jeddah', () => {
    const km = calculateDistanceKm(24.7136, 46.6753, 21.4858, 39.1925);
    assert.ok(km > 830 && km < 870, `Expected ~847km, got ${km}`);
  });

  it('formats distances below 1km in meters and >= 1km in kilometers', () => {
    assert.equal(formatDistance(0), '0 m');
    assert.equal(formatDistance(0.4567), '457 m');
    assert.equal(formatDistance(1), '1.00 km');
    assert.equal(formatDistance(12.3456), '12.35 km');
    assert.equal(PICKUP_GEOFENCE_RADIUS_KM, 1.0);
  });
});

describe('utils/geo: verifyLocationWithinBuffer', () => {
  const prevDev = (globalThis as any).__DEV__;
  const prevNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    locationState.foregroundGranted = true;
    locationState.requestedGranted = true;
    locationState.coords = { latitude: 24.7136, longitude: 46.6753 };
    locationState.geocodeResult = [];
  });

  afterEach(() => {
    (globalThis as any).__DEV__ = prevDev;
    process.env.NODE_ENV = prevNodeEnv;
  });

  it('bypasses geofencing in dev mode', async () => {
    (globalThis as any).__DEV__ = true;
    const res = await verifyLocationWithinBuffer({
      latitude: 21.4858,
      longitude: 39.1925,
      address: 'Far away Jeddah',
    });
    assert.equal(res.verified, true);
    assert.equal(res.distanceMeters, 50);
  });

  it('fails when location permission is denied in production mode', async () => {
    (globalThis as any).__DEV__ = false;
    process.env.NODE_ENV = 'production';
    locationState.foregroundGranted = false;
    locationState.requestedGranted = false;

    const res = await verifyLocationWithinBuffer({
      latitude: 24.7136,
      longitude: 46.6753,
      address: 'Riyadh Depot',
    });
    assert.equal(res.verified, false);
    assert.match(res.error || '', /permission is required/i);
  });

  it('verifies when driver is within radius and rejects when outside radius', async () => {
    (globalThis as any).__DEV__ = false;
    process.env.NODE_ENV = 'production';

    const near = await verifyLocationWithinBuffer(
      { latitude: 24.714, longitude: 46.6755, address: 'Nearby' },
      1.0
    );
    assert.equal(near.verified, true);
    assert.ok(near.distanceKm !== null && near.distanceKm < 1.0);

    const far = await verifyLocationWithinBuffer(
      { latitude: 21.4858, longitude: 39.1925, address: 'Jeddah' },
      1.0
    );
    assert.equal(far.verified, false);
    assert.ok(far.distanceKm !== null && far.distanceKm > 800);
  });

  it('geocodes missing target coordinates and handles unresolvable coordinates gracefully', async () => {
    (globalThis as any).__DEV__ = false;
    process.env.NODE_ENV = 'production';

    locationState.geocodeResult = [{ latitude: 24.7137, longitude: 46.6754 }];
    const geocoded = await verifyLocationWithinBuffer({
      address: 'Al Sulay',
      city: 'Riyadh',
    });
    assert.equal(geocoded.verified, true);
    assert.deepEqual(geocoded.targetCoords, { latitude: 24.7137, longitude: 46.6754 });

    locationState.geocodeResult = [];
    const missing = await verifyLocationWithinBuffer({
      address: 'Unknown Place',
    });
    assert.equal(missing.verified, true);
    assert.equal(missing.isCoordinateMissing, true);
  });
});
