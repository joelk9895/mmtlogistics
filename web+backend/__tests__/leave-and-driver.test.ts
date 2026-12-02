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
  leaveDaysInYear,
  leaveBalance,
} = jiti(path.join(webRoot, 'lib/leave-balance.ts')) as typeof import('@/lib/leave-balance');

const {
  isCurrentlyOnLeave,
  effectiveDriverStatus,
} = jiti(path.join(webRoot, 'lib/driver-availability.ts')) as typeof import('@/lib/driver-availability');

describe('lib/leave-balance: leaveDaysInYear', () => {
  it('counts single-day and multi-day leaves within a year inclusively', () => {
    assert.equal(
      leaveDaysInYear(
        { startDate: new Date('2026-05-10T00:00:00Z'), endDate: new Date('2026-05-10T23:59:59Z') },
        2026
      ),
      1
    );
    assert.equal(
      leaveDaysInYear(
        { startDate: new Date('2026-05-10T00:00:00Z'), endDate: new Date('2026-05-14T00:00:00Z') },
        2026
      ),
      5
    );
  });

  it('clips leaves spanning a year boundary to the requested year', () => {
    const crossYear = {
      startDate: new Date('2025-12-29T00:00:00Z'),
      endDate: new Date('2026-01-03T00:00:00Z'),
    };
    assert.equal(leaveDaysInYear(crossYear, 2025), 3); // Dec 29, 30, 31
    assert.equal(leaveDaysInYear(crossYear, 2026), 3); // Jan 1, 2, 3
    assert.equal(leaveDaysInYear(crossYear, 2027), 0);
  });

  it('handles leap year dates properly', () => {
    assert.equal(
      leaveDaysInYear(
        { startDate: new Date('2024-02-28T00:00:00Z'), endDate: new Date('2024-03-01T00:00:00Z') },
        2024
      ),
      3
    );
  });
});

describe('lib/leave-balance: leaveBalance', () => {
  it('computes approved, pending, reserved, and remaining days while ignoring rejected', () => {
    const result = leaveBalance(
      [
        {
          startDate: new Date('2026-02-01T00:00:00Z'),
          endDate: new Date('2026-02-05T00:00:00Z'),
          status: 'APPROVED', // 5 days
        },
        {
          startDate: new Date('2026-03-10T00:00:00Z'),
          endDate: new Date('2026-03-12T00:00:00Z'),
          status: 'PENDING', // 3 days
        },
        {
          startDate: new Date('2026-04-01T00:00:00Z'),
          endDate: new Date('2026-04-10T00:00:00Z'),
          status: 'REJECTED', // ignored
        },
      ],
      21,
      2026
    );

    assert.deepEqual(result, {
      year: 2026,
      allowance: 21,
      approved: 5,
      pending: 3,
      reserved: 8,
      remaining: 13,
    });
  });

  it('clamps remaining leave balance at 0 when reserved exceeds allowance', () => {
    const result = leaveBalance(
      [
        {
          startDate: new Date('2026-01-01T00:00:00Z'),
          endDate: new Date('2026-01-30T00:00:00Z'),
          status: 'APPROVED', // 30 days
        },
      ],
      21,
      2026
    );

    assert.equal(result.reserved, 30);
    assert.equal(result.remaining, 0);
  });
});

describe('lib/driver-availability: isCurrentlyOnLeave & effectiveDriverStatus', () => {
  it('returns true when now is within [startDate, endDate] inclusive', () => {
    const leaves = [
      { startDate: new Date('2026-11-20T00:00:00Z'), endDate: new Date('2026-11-25T23:59:59Z') },
    ];

    assert.equal(isCurrentlyOnLeave(leaves, new Date('2026-11-20T00:00:00Z')), true);
    assert.equal(isCurrentlyOnLeave(leaves, new Date('2026-11-22T12:00:00Z')), true);
    assert.equal(isCurrentlyOnLeave(leaves, new Date('2026-11-25T23:59:59Z')), true);
    assert.equal(isCurrentlyOnLeave(leaves, new Date('2026-11-19T23:59:59Z')), false);
    assert.equal(isCurrentlyOnLeave(leaves, new Date('2026-11-26T00:00:00Z')), false);
    assert.equal(isCurrentlyOnLeave([], new Date('2026-11-22T12:00:00Z')), false);
  });

  it('derives ON_LEAVE / ACTIVE from leave state and preserves other administrative statuses', () => {
    assert.equal(effectiveDriverStatus('ACTIVE', true), 'ON_LEAVE');
    assert.equal(effectiveDriverStatus('ACTIVE', false), 'ACTIVE');
    assert.equal(effectiveDriverStatus('ON_LEAVE', false), 'ACTIVE');
    assert.equal(effectiveDriverStatus('ON_LEAVE', true), 'ON_LEAVE');
    assert.equal(effectiveDriverStatus('SUSPENDED', true), 'SUSPENDED');
    assert.equal(effectiveDriverStatus('OFF_DUTY', false), 'OFF_DUTY');
  });
});
