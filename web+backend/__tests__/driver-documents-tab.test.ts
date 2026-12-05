import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DriverDocumentChecklistItem } from '@/lib/driver-documents';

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

const driverDocumentsTabModule = jiti(path.join(webRoot, 'components/DriverDocumentsTab.tsx')) as {
  DriverDocumentsTab: React.ComponentType<{
    driverId: string;
    driverName: string;
    onDocumentsChanged?: () => void;
  }>;
  groupChecklistBySection: (
    checklist: readonly DriverDocumentChecklistItem[]
  ) => Array<{ section: string; items: DriverDocumentChecklistItem[] }>;
  formatDocumentDateLabel: (dateValue: string | Date | null | undefined) => string;
};

describe('components/DriverDocumentsTab', () => {
  it('groups checklist items strictly in UI section order and omits empty sections', () => {
    const sampleItems: DriverDocumentChecklistItem[] = [
      {
        docType: 'MEDICAL_CERTIFICATE',
        label: 'Medical Fitness Certificate',
        section: 'Medical',
        storageFolder: 'drivers/medical',
        storedDocumentId: null,
        fileUrl: null,
        hasFile: false,
        referenceNo: null,
        issueDate: null,
        expiryDate: null,
        notes: null,
        expiryStatus: 'NO_EXPIRY',
        uploadedAt: null,
      },
      {
        docType: 'IQAMA',
        label: 'Iqama / Resident ID',
        section: 'Residency & Passport',
        storageFolder: 'drivers/documents',
        storedDocumentId: 'doc-1',
        fileUrl: '/api/storage?key=drivers%2Fdocuments%2Fiqama.pdf',
        hasFile: true,
        referenceNo: '2489001122',
        issueDate: null,
        expiryDate: '2027-01-01T00:00:00.000Z',
        notes: null,
        expiryStatus: 'VALID',
        uploadedAt: '2026-12-05T00:00:00.000Z',
      },
    ];

    const grouped = driverDocumentsTabModule.groupChecklistBySection(sampleItems);

    assert.equal(grouped.length, 2);
    assert.equal(grouped[0].section, 'Residency & Passport');
    assert.equal(grouped[1].section, 'Medical');
  });

  it('formats valid and invalid document dates safely', () => {
    assert.equal(driverDocumentsTabModule.formatDocumentDateLabel(null), '—');
    assert.equal(driverDocumentsTabModule.formatDocumentDateLabel('invalid-date'), '—');
    const formatted = driverDocumentsTabModule.formatDocumentDateLabel('2026-12-06T00:00:00.000Z');
    assert.ok(formatted.includes('2026'));
  });

  it('renders loading state with driver name initially', () => {
    const html = renderToStaticMarkup(
      React.createElement(driverDocumentsTabModule.DriverDocumentsTab, {
        driverId: 'drv-1',
        driverName: 'Tariq Al-Harbi',
      })
    );

    assert.ok(html.includes('Tariq Al-Harbi'));
    assert.ok(html.includes('Loading stored documents'));
  });
});
