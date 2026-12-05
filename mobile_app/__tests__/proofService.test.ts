import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const { pickerState } = mobileJiti('expo-image-picker') as typeof import('./mocks/expo-image-picker');
const { alerts } = mobileJiti('react-native') as typeof import('./mocks/react-native');
const { api } = mobileJiti(path.join(mobileRoot, 'src/services/api.ts')) as typeof import('../src/services/api');
const {
  captureProofPhoto,
  pickProofPhotoFromLibrary,
  processAndUploadProof,
} = mobileJiti(path.join(mobileRoot, 'src/services/proofService.ts')) as typeof import('../src/services/proofService');

describe('services/proofService', () => {
  const originalUploadFile = api.uploadFile.bind(api);

  beforeEach(() => {
    alerts.length = 0;
    pickerState.cameraPermission = 'granted';
    pickerState.libraryPermission = 'granted';
    pickerState.cameraResult = { canceled: false, assets: [{ uri: 'file:///tmp/cam.jpg' }] };
    pickerState.libraryResult = { canceled: false, assets: [{ uri: 'file:///tmp/lib.jpg' }] };
    api.uploadFile = async () => ({ url: 'https://cdn.mmt.sa/proof.jpg' });
  });

  afterEach(() => {
    api.uploadFile = originalUploadFile;
  });

  it('captureProofPhoto handles granted, canceled, and denied permissions', async () => {
    assert.equal(await captureProofPhoto(), 'file:///tmp/cam.jpg');

    pickerState.cameraResult = { canceled: true, assets: [] };
    assert.equal(await captureProofPhoto(), null);

    pickerState.cameraPermission = 'denied';
    assert.equal(await captureProofPhoto(), null);
    assert.equal(alerts[0].title, 'Camera Permission Needed');
  });

  it('pickProofPhotoFromLibrary handles granted, canceled, and denied permissions', async () => {
    assert.equal(await pickProofPhotoFromLibrary(), 'file:///tmp/lib.jpg');

    pickerState.libraryResult = { canceled: true, assets: [] };
    assert.equal(await pickProofPhotoFromLibrary(), null);

    pickerState.libraryPermission = 'denied';
    assert.equal(await pickProofPhotoFromLibrary(), null);
    assert.equal(alerts[0].title, 'Library Permission Needed');
  });

  it('processAndUploadProof returns captured metadata when no photoUri is provided', async () => {
    const proof = await processAndUploadProof(null, {
      orderId: 'ord-1',
      taskType: 'DROPOFF',
      receiverName: 'Tariq',
      signatureUri: '{"paths":[]}',
    });

    assert.equal(proof.orderId, 'ord-1');
    assert.equal(proof.taskType, 'DROPOFF');
    assert.equal(proof.status, 'captured');
    assert.equal(proof.storageProvider, 'local_temporary');
    assert.equal(proof.photoUrl, undefined);
    assert.equal(proof.signatureUri, '{"paths":[]}');
  });

  it('processAndUploadProof marks proof uploaded on success and pending_sync on upload failure', async () => {
    const uploaded = await processAndUploadProof('file:///tmp/cam.jpg', {
      orderId: 'ord-2',
      taskType: 'PICKUP',
    });
    assert.equal(uploaded.status, 'uploaded');
    assert.equal(uploaded.storageProvider, 'server_upload');
    assert.equal(uploaded.photoUrl, 'https://cdn.mmt.sa/proof.jpg');

    api.uploadFile = async () => {
      throw new Error('Network offline');
    };
    const fallback = await processAndUploadProof('file:///tmp/cam.jpg', {
      orderId: 'ord-3',
      taskType: 'PICKUP',
    });
    assert.equal(fallback.status, 'pending_sync');
    assert.equal(fallback.storageProvider, 'local_temporary');
    assert.equal(fallback.photoUrl, undefined);
  });

  it('passes orders/proofs folder and records s3_bucket when uploaded to S3', async () => {
    let capturedFolder: string | undefined;
    api.uploadFile = async (_uri, _fileName, _mimeType, folder) => {
      capturedFolder = folder;
      return {
        url: '/api/storage?key=orders%2Fproofs%2Fcam.jpg',
        key: 'orders/proofs/cam.jpg',
        provider: 's3',
      };
    };

    const uploaded = await processAndUploadProof('file:///tmp/cam.jpg', {
      orderId: 'ord-s3',
      taskType: 'DROPOFF',
    });

    assert.equal(capturedFolder, 'orders/proofs');
    assert.equal(uploaded.status, 'uploaded');
    assert.equal(uploaded.storageProvider, 's3_bucket');
    assert.equal(uploaded.photoUrl, '/api/storage?key=orders%2Fproofs%2Fcam.jpg');
  });
});
