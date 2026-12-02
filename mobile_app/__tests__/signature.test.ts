import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const { Platform } = mobileJiti('react-native') as typeof import('./mocks/react-native');
const { SignatureImage } = mobileJiti(
  path.join(mobileRoot, 'src/components/SignatureImage.tsx')
) as typeof import('../src/components/SignatureImage');
const { SignaturePadModal } = mobileJiti(
  path.join(mobileRoot, 'src/components/SignaturePadModal.tsx')
) as typeof import('../src/components/SignaturePadModal');

describe('components/SignatureImage', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  it('renders null when signature is missing or empty', () => {
    assert.equal(renderToStaticMarkup(React.createElement(SignatureImage, { signature: null })), '');
    assert.equal(renderToStaticMarkup(React.createElement(SignatureImage, { signature: '' })), '');
  });

  it('renders smooth SVG quadratic Bezier path on Web for vector JSON signatures', () => {
    Platform.OS = 'web';
    const sigPayload = JSON.stringify({
      width: 120,
      height: 50,
      paths: [
        [
          { x: 10, y: 10 },
          { x: 40, y: 30 },
          { x: 80, y: 15 },
        ],
      ],
    });

    const html = renderToStaticMarkup(
      React.createElement(SignatureImage, { signature: sigPayload, color: '#0f172a' })
    );
    assert.match(html, /<svg/);
    assert.match(html, /viewBox="0 0 120 50"/);
    assert.match(html, /<path/);
    assert.match(html, /Q 40\.0 30\.0, 60\.0 22\.5/);
  });

  it('renders continuous rotated segment Views and round caps on Native for vector JSON signatures', () => {
    Platform.OS = 'ios';
    const sigPayload = JSON.stringify({
      width: 100,
      height: 40,
      paths: [
        [
          { x: 5, y: 5 },
          { x: 50, y: 20 },
        ],
      ],
    });

    const html = renderToStaticMarkup(
      React.createElement(SignatureImage, { signature: sigPayload })
    );
    assert.doesNotMatch(html, /<svg/);
    assert.match(html, /<div/);
  });

  it('falls back to PNG/dataUrl image rendering when no vector paths exist', () => {
    Platform.OS = 'web';
    const pngPayload = JSON.stringify({ png: 'data:image/png;base64,ABC123' });
    const webHtml = renderToStaticMarkup(
      React.createElement(SignatureImage, { signature: pngPayload })
    );
    assert.match(webHtml, /<img/);
    assert.match(webHtml, /src="data:image\/png;base64,ABC123"/);

    Platform.OS = 'ios';
    const nativeHtml = renderToStaticMarkup(
      React.createElement(SignatureImage, { signature: 'https://cdn.mmt.sa/sig.png' })
    );
    assert.match(nativeHtml, /<img/);
    assert.match(nativeHtml, /src="https:\/\/cdn\.mmt\.sa\/sig\.png"/);
  });
});

describe('components/SignaturePadModal', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  it('renders nothing when visible is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(SignaturePadModal, {
        visible: false,
        onClose: () => {},
        onSave: () => {},
      })
    );
    assert.equal(html, '');
  });

  it('renders title, subtitle, signerName, and action buttons when visible is true', () => {
    const html = renderToStaticMarkup(
      React.createElement(SignaturePadModal, {
        visible: true,
        onClose: () => {},
        onSave: () => {},
        title: 'Receiver Signature',
        subtitle: 'Sign above the line',
        signerName: 'Abdullah',
      })
    );

    assert.match(html, /Receiver Signature/);
    assert.match(html, /Sign above the line/);
    assert.match(html, /Signer: Abdullah/);
    assert.match(html, /Clear \/ مسح/);
    assert.match(html, /Cancel/);
    assert.match(html, /Accept Signature/);
  });

  it('renders HTML canvas element on Web when visible is true', () => {
    Platform.OS = 'web';
    const html = renderToStaticMarkup(
      React.createElement(SignaturePadModal, {
        visible: true,
        onClose: () => {},
        onSave: () => {},
      })
    );
    assert.match(html, /<canvas/);
  });
});
