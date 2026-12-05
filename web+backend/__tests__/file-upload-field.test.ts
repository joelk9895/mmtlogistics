import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
Object.assign(globalThis, { React });
const jiti = createJiti(import.meta.url, {
  jsx: true,
  alias: {
    '@': webRoot,
  },
});

const viewerModule = jiti(path.join(webRoot, 'components/ui/DocumentViewerModal.tsx')) as typeof import('@/components/ui/DocumentViewerModal');
const uploadFieldModule = jiti(path.join(webRoot, 'components/ui/FileUploadField.tsx')) as typeof import('@/components/ui/FileUploadField');

describe('components/ui/DocumentViewerModal and FileUploadField', () => {
  it('extracts clean display filenames and identifies PDF storage references', () => {
    assert.equal(
      viewerModule.extractDocumentDisplayName('/api/storage?key=drivers%2Fdocuments%2Fa1b2c3d4e5f6-iqama-scan.pdf'),
      'iqama-scan.pdf'
    );
    assert.equal(
      viewerModule.extractDocumentDisplayName('https://bucket.s3.amazonaws.com/docs/contract.pdf?X-Amz-Signature=abc'),
      'contract.pdf'
    );
    assert.equal(viewerModule.extractDocumentDisplayName(''), 'Attached file');

    assert.equal(viewerModule.isPdfDocumentUrl('/api/storage?key=drivers%2Fmedical%2Fcert.PDF'), true);
    assert.equal(viewerModule.isPdfDocumentUrl('/api/storage?key=drivers%2Fphotos%2Favatar.webp'), false);
    assert.equal(uploadFieldModule.isPdfStorageReference('/uploads/orders/waybill.pdf'), true);
  });

  it('renders FileUploadField without a manual text input and shows View when attached', () => {
    const emptyMarkup = renderToStaticMarkup(
      React.createElement(uploadFieldModule.FileUploadField, {
        value: '',
        onChange: () => {},
        folder: 'drivers/documents',
        placeholder: 'Upload Iqama copy',
      })
    );

    assert.ok(!emptyMarkup.includes('type="text"'));
    assert.ok(emptyMarkup.includes('Upload Iqama copy'));
    assert.ok(!emptyMarkup.includes('>View<'));

    const populatedMarkup = renderToStaticMarkup(
      React.createElement(uploadFieldModule.FileUploadField, {
        value: '/api/storage?key=drivers%2Fdocuments%2Fa1b2c3d4e5f6-iqama.pdf',
        onChange: () => {},
        folder: 'drivers/documents',
      })
    );

    assert.ok(!populatedMarkup.includes('type="text"'));
    assert.ok(populatedMarkup.includes('iqama.pdf'));
    assert.ok(populatedMarkup.includes('View'));
    assert.ok(populatedMarkup.includes('Replace'));
  });

  it('renders DocumentViewerModal only when open and embeds PDF iframe vs image preview cleanly', () => {
    const closedMarkup = renderToStaticMarkup(
      React.createElement(viewerModule.DocumentViewerModal, {
        isOpen: false,
        fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fiqama.pdf',
        onClose: () => {},
      })
    );
    assert.equal(closedMarkup, '');

    const pdfMarkup = renderToStaticMarkup(
      React.createElement(viewerModule.DocumentViewerModal, {
        isOpen: true,
        fileUrl: 'https://cdn.example.com/iqama.pdf',
        title: 'Iqama PDF',
        onClose: () => {},
      })
    );
    assert.ok(pdfMarkup.includes('<iframe'));
    assert.ok(pdfMarkup.includes('Iqama PDF'));
    assert.ok(pdfMarkup.includes('Open in New Tab'));

    const imageMarkup = renderToStaticMarkup(
      React.createElement(viewerModule.DocumentViewerModal, {
        isOpen: true,
        fileUrl: 'https://cdn.example.com/photo.webp',
        title: 'Driver Photo',
        onClose: () => {},
      })
    );
    assert.ok(!imageMarkup.includes('<iframe'));
    assert.ok(imageMarkup.includes('Driver Photo'));
  });
});
