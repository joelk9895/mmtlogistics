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

const { isEditableKeyboardTarget } = jiti(
  path.join(webRoot, 'lib/keyboard.ts')
) as typeof import('@/lib/keyboard');

describe('lib/keyboard: isEditableKeyboardTarget', () => {
  it('returns true for input, textarea, select, and contentEditable targets', () => {
    assert.equal(isEditableKeyboardTarget({ tagName: 'INPUT' }), true);
    assert.equal(isEditableKeyboardTarget({ tagName: 'textarea' }), true);
    assert.equal(isEditableKeyboardTarget({ tagName: 'Select' }), true);
    assert.equal(isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: true }), true);
  });

  it('returns false for non-editable elements and objects without tagName such as window', () => {
    assert.equal(isEditableKeyboardTarget({ tagName: 'BUTTON' }), false);
    assert.equal(isEditableKeyboardTarget({ tagName: 'BODY' }), false);
    assert.equal(isEditableKeyboardTarget({}), false);
    assert.equal(isEditableKeyboardTarget({ tagName: undefined }), false);
    assert.equal(isEditableKeyboardTarget({ tagName: 123 }), false);
  });

  it('handles null, undefined, and primitive values without throwing', () => {
    assert.equal(isEditableKeyboardTarget(null), false);
    assert.equal(isEditableKeyboardTarget(undefined), false);
    assert.equal(isEditableKeyboardTarget('input'), false);
  });
});
