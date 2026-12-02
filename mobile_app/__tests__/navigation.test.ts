import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const { openedUrls, linkingState } = mobileJiti('expo-linking') as typeof import('./mocks/expo-linking');
const { Platform, alerts } = mobileJiti('react-native') as typeof import('./mocks/react-native');
const {
  openGoogleMaps,
  openWaze,
  openNativeMaps,
  callPhoneNumber,
} = mobileJiti(path.join(mobileRoot, 'src/utils/navigation.ts')) as typeof import('../src/utils/navigation');

describe('utils/navigation', () => {
  beforeEach(() => {
    openedUrls.length = 0;
    alerts.length = 0;
    linkingState.canOpen = () => true;
    Platform.OS = 'ios';
  });

  it('openGoogleMaps opens coordinates URL, address URL, or alerts if missing', async () => {
    await openGoogleMaps({ latitude: 24.7, longitude: 46.6 });
    assert.equal(
      openedUrls[0],
      'https://www.google.com/maps/dir/?api=1&destination=24.7,46.6&travelmode=driving'
    );

    await openGoogleMaps({ address: 'Al Sulay, Riyadh' });
    assert.equal(
      openedUrls[1],
      'https://www.google.com/maps/dir/?api=1&destination=Al%20Sulay%2C%20Riyadh&travelmode=driving'
    );

    await openGoogleMaps({});
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].title, 'Location Missing');
  });

  it('openWaze opens Waze URL when supported and falls back to Google Maps otherwise', async () => {
    await openWaze({ latitude: 24.7, longitude: 46.6 });
    assert.equal(openedUrls[0], 'https://waze.com/ul?ll=24.7,46.6&navigate=yes');

    linkingState.canOpen = (url: string) => url.startsWith('https://www.google.com');
    await openWaze({ address: 'Jeddah Port' });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(
      openedUrls[1],
      'https://www.google.com/maps/dir/?api=1&destination=Jeddah%20Port&travelmode=driving'
    );
  });

  it('openNativeMaps uses Apple Maps on iOS and falls back to Google Maps on Android', async () => {
    Platform.OS = 'ios';
    await openNativeMaps({ latitude: 24.7, longitude: 46.6 });
    assert.equal(openedUrls[0], 'maps://?daddr=24.7,46.6&dirflg=d');

    Platform.OS = 'android';
    await openNativeMaps({ latitude: 24.7, longitude: 46.6 });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(
      openedUrls[1],
      'https://www.google.com/maps/dir/?api=1&destination=24.7,46.6&travelmode=driving'
    );
  });

  it('callPhoneNumber strips formatting characters and alerts if dialing is unsupported', async () => {
    await callPhoneNumber('+966 50-123 (4567)');
    assert.equal(openedUrls[0], 'tel:+966501234567');

    linkingState.canOpen = () => false;
    await callPhoneNumber('+966 50 123 4567');
    assert.equal(alerts[0].title, 'Cannot Call');
  });
});
