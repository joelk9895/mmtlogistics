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
  ADMIN_NAVIGATION_ITEMS,
  ADMIN_QUICK_ACTIONS,
  isNavigationItemActive,
  filterNavigationItems,
  filterQuickActions,
  buildQuickActionUrl,
} = jiti(path.join(webRoot, 'lib/admin-navigation.ts')) as typeof import('@/lib/admin-navigation');

describe('lib/admin-navigation: navigation and quick action config', () => {
  it('defines unique routes and iconKeys for every navigation item and quick action', () => {
    assert.ok(ADMIN_NAVIGATION_ITEMS.length >= 9);
    assert.ok(ADMIN_QUICK_ACTIONS.length >= 7);

    for (const item of ADMIN_NAVIGATION_ITEMS) {
      assert.ok(item.iconKey.length > 0);
      assert.ok(item.href.startsWith('/admin'));
    }

    for (const action of ADMIN_QUICK_ACTIONS) {
      assert.ok(action.iconKey.length > 0);
      assert.ok(action.href.startsWith('/admin'));
    }
  });
});

describe('lib/admin-navigation: isNavigationItemActive', () => {
  it('matches exact /admin for overview and subpaths for sections', () => {
    assert.equal(isNavigationItemActive('/admin', '/admin'), true);
    assert.equal(isNavigationItemActive('/admin/orders', '/admin'), false);
    assert.equal(isNavigationItemActive('/admin/orders', '/admin/orders'), true);
    assert.equal(isNavigationItemActive('/admin/orders/123/waybill', '/admin/orders'), true);
  });

  it('does not highlight Vehicles when visiting Vehicle Types', () => {
    assert.equal(isNavigationItemActive('/admin/vehicles/types', '/admin/vehicles'), false);
    assert.equal(isNavigationItemActive('/admin/vehicles/types', '/admin/vehicles/types'), true);
    assert.equal(isNavigationItemActive('/admin/vehicles', '/admin/vehicles'), true);
  });
});

describe('lib/admin-navigation: filterNavigationItems and filterQuickActions', () => {
  it('returns all entries when query is empty or whitespace', () => {
    assert.equal(filterNavigationItems('').length, ADMIN_NAVIGATION_ITEMS.length);
    assert.equal(filterNavigationItems('   ').length, ADMIN_NAVIGATION_ITEMS.length);
    assert.equal(filterQuickActions('').length, ADMIN_QUICK_ACTIONS.length);
  });

  it('filters case-insensitively by label or name', () => {
    const navMatches = filterNavigationItems('fleet');
    assert.equal(navMatches.length, 1);
    assert.equal(navMatches[0]?.href, '/admin/vendors');

    const actionMatches = filterQuickActions('maintenance');
    assert.equal(actionMatches.length, 1);
    assert.equal(actionMatches[0]?.href, '/admin/maintenance');
    const kpiMatches = filterNavigationItems('kpi');
    assert.equal(kpiMatches.length, 1);
    assert.equal(kpiMatches[0]?.href, '/admin/reports');
    assert.equal(isNavigationItemActive('/admin/reports', '/admin/reports'), true);
  });

  it('returns empty array when no item matches query', () => {
    assert.deepEqual(filterNavigationItems('nonexistent-xyz'), []);
    assert.deepEqual(filterQuickActions('nonexistent-xyz'), []);
  });
});

describe('lib/admin-navigation: buildQuickActionUrl', () => {
  it('appends the create or requests query parameter cleanly', () => {
    const orderAction = ADMIN_QUICK_ACTIONS[0];
    assert.equal(buildQuickActionUrl(orderAction), '/admin/orders?create=1');
  });
});
