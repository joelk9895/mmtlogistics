import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  alias: {
    '@': webRoot,
  },
});

const {
  DEFAULT_DEBOUNCE_DELAY_MS,
  normalizeDebounceDelay,
  isAbortError,
} = jiti(path.join(webRoot, 'lib/use-debounced-value.ts')) as typeof import('@/lib/use-debounced-value');

describe('lib/use-debounced-value: normalizeDebounceDelay', () => {
  it('returns integer delay for valid non-negative numbers', () => {
    assert.equal(normalizeDebounceDelay(250), 250);
    assert.equal(normalizeDebounceDelay(0), 0);
    assert.equal(normalizeDebounceDelay(150.9), 150);
  });

  it('falls back to default delay for negative, NaN, or infinite inputs', () => {
    assert.equal(normalizeDebounceDelay(-10), DEFAULT_DEBOUNCE_DELAY_MS);
    assert.equal(normalizeDebounceDelay(Number.NaN), DEFAULT_DEBOUNCE_DELAY_MS);
    assert.equal(normalizeDebounceDelay(Number.POSITIVE_INFINITY), DEFAULT_DEBOUNCE_DELAY_MS);
  });
});

describe('lib/use-debounced-value: isAbortError', () => {
  it('detects DOMException or Error instances named AbortError', () => {
    const abortError = new Error('Aborted');
    abortError.name = 'AbortError';

    assert.equal(isAbortError(abortError), true);
    assert.equal(isAbortError({ name: 'AbortError' }), true);
  });

  it('returns false for other errors and non-object values', () => {
    assert.equal(isAbortError(new Error('Network failure')), false);
    assert.equal(isAbortError(null), false);
    assert.equal(isAbortError(undefined), false);
    assert.equal(isAbortError('AbortError'), false);
  });
});
