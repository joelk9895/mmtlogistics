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
  SHARED_INPUT_CLASS,
  SHARED_SELECT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  MODAL_CLOSE_BUTTON_CLASS,
  PAGE_TITLE_CLASS,
  PAGE_SUBTITLE_CLASS,
  formatStatusLabel,
  getStatusStyle,
  joinClasses,
} = jiti(path.join(webRoot, 'lib/ui-styles.ts')) as typeof import('@/lib/ui-styles');

describe('lib/ui-styles: shared style constants', () => {
  it('uses consistent input background token and rounded-lg border radius', () => {
    assert.ok(SHARED_INPUT_CLASS.includes('bg-[var(--input-bg)]'));
    assert.ok(SHARED_INPUT_CLASS.includes('rounded-lg'));
    assert.equal(SHARED_SELECT_CLASS, SHARED_INPUT_CLASS);
  });

  it('uses rounded-lg across buttons and modals and standardizes typography', () => {
    assert.ok(PRIMARY_BUTTON_CLASS.includes('rounded-lg'));
    assert.ok(SECONDARY_BUTTON_CLASS.includes('rounded-lg'));
    assert.ok(MODAL_CLOSE_BUTTON_CLASS.includes('rounded-lg'));
    assert.ok(PAGE_TITLE_CLASS.includes('text-2xl font-semibold'));
    assert.ok(PAGE_SUBTITLE_CLASS.includes('text-sm'));
  });
});

describe('lib/ui-styles: formatStatusLabel', () => {
  it('formats snake_case status strings into title case words', () => {
    assert.equal(formatStatusLabel('IN_TRANSIT'), 'In Transit');
    assert.equal(formatStatusLabel('PENDING_VERIFICATION'), 'Pending Verification');
    assert.equal(formatStatusLabel('ACTIVE'), 'Active');
  });

  it('returns Unknown when status is empty or whitespace', () => {
    assert.equal(formatStatusLabel(''), 'Unknown');
    assert.equal(formatStatusLabel('   '), 'Unknown');
  });
});

describe('lib/ui-styles: getStatusStyle', () => {
  it('returns mapped status styles for known order, driver, vehicle, and vendor statuses', () => {
    assert.equal(getStatusStyle('PENDING').label, 'Pending');
    assert.ok(getStatusStyle('PENDING').textClass.includes('amber'));
    assert.equal(getStatusStyle('IN_TRANSIT').label, 'In Transit');
    assert.ok(getStatusStyle('IN_TRANSIT').textClass.includes('blue'));
    assert.equal(getStatusStyle('ACTIVE').label, 'Active');
    assert.ok(getStatusStyle('ACTIVE').textClass.includes('emerald'));
    assert.equal(getStatusStyle('BLACKLISTED').label, 'Blacklisted');
    assert.ok(getStatusStyle('BLACKLISTED').textClass.includes('red'));
    assert.equal(getStatusStyle('VALID').label, 'Verified Active');
  });

  it('normalizes lowercase and whitespace around status strings', () => {
    const matched = getStatusStyle('  in_maintenance  ');
    assert.equal(matched.label, 'In Maintenance');
    assert.ok(matched.textClass.includes('amber'));
  });

  it('returns formatted fallback style for unknown statuses and default for nullish values', () => {
    const custom = getStatusStyle('CUSTOM_REVIEW');
    assert.equal(custom.label, 'Custom Review');
    assert.equal(custom.textClass, 'text-[var(--muted)]');

    assert.equal(getStatusStyle(null).label, 'Unknown');
    assert.equal(getStatusStyle(undefined).label, 'Unknown');
    assert.equal(getStatusStyle('').label, 'Unknown');
  });
});

describe('lib/ui-styles: joinClasses', () => {
  it('joins truthy class strings and ignores falsy entries', () => {
    assert.equal(joinClasses('px-4', false, null, undefined, 'py-2', ''), 'px-4 py-2');
    assert.equal(joinClasses(false, null), '');
  });
});
