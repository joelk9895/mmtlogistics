import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mobileJiti, mobileRoot } from './helpers/loadMobile.ts';

const calendarModule = mobileJiti(path.join(mobileRoot, 'src/components/CalendarPicker.tsx')) as {
  default: React.ComponentType<any>;
  toDateString: (d: Date) => string;
  getDaysCount: (startStr: string, endStr: string) => number;
  formatDisplayDate: (dateStr: string) => string;
};

const { toDateString, getDaysCount, formatDisplayDate, default: CalendarPicker } = calendarModule;

describe('components/CalendarPicker: utility functions', () => {
  it('toDateString formats dates into YYYY-MM-DD with 2-digit zero padding', () => {
    const d1 = new Date(2026, 0, 5); // Jan 5, 2026
    assert.equal(toDateString(d1), '2026-01-05');

    const d2 = new Date(2026, 11, 25); // Dec 25, 2026
    assert.equal(toDateString(d2), '2026-12-25');
  });

  it('getDaysCount calculates inclusive days and handles invalid spans', () => {
    assert.equal(getDaysCount('', '2026-05-10'), 0);
    assert.equal(getDaysCount('2026-05-10', ''), 0);

    // Single day
    assert.equal(getDaysCount('2026-06-01', '2026-06-01'), 1);

    // Multi-day inclusive range
    assert.equal(getDaysCount('2026-06-01', '2026-06-05'), 5);

    // Month boundary
    assert.equal(getDaysCount('2026-05-30', '2026-06-02'), 4);

    // End date before start date
    assert.equal(getDaysCount('2026-06-10', '2026-06-01'), 0);

    // Leap year boundary (Feb 28, 2024 to Mar 1, 2024 = 3 days)
    assert.equal(getDaysCount('2024-02-28', '2024-03-01'), 3);
  });

  it('formatDisplayDate formats date strings into readable human format', () => {
    assert.equal(formatDisplayDate(''), '');

    const formatted = formatDisplayDate('2026-08-15');
    assert.ok(formatted.includes('Aug') || formatted.includes('August'));
    assert.ok(formatted.includes('15'));
  });
});

describe('components/CalendarPicker: UI rendering', () => {
  it('renders days of week headers and formatted range summary', () => {
    const html = renderToStaticMarkup(
      React.createElement(CalendarPicker, {
        startDate: '2026-07-10',
        endDate: '2026-07-15',
        onSelectRange: () => {},
        minDate: '2026-07-01',
        remainingQuota: 14,
      })
    );

    // Days of week
    assert.ok(html.includes('Sun'));
    assert.ok(html.includes('Mon'));
    assert.ok(html.includes('Fri'));

    // Remaining quota badge
    assert.ok(html.includes('14') || html.includes('Quota'));

    // Displays selected start and end
    assert.ok(html.includes('Jul') || html.includes('10'));
    assert.ok(html.includes('15'));
  });
});
