import { describe, it, expect } from 'vitest';
import {
  getLocalDateString,
  getMonthKey,
  getMonthBounds,
  addMonths,
  isPastDate,
  daysUntil,
} from './date';

describe('date utils', () => {
  it('formats local date as YYYY-MM-DD without UTC shifting', () => {
    const d = new Date(2026, 11, 31, 0, 5, 0); // Dec 31, 2026 00:05 local
    expect(getLocalDateString(d)).toBe('2026-12-31');
  });

  it('computes month key and bounds accurately', () => {
    expect(getMonthKey(2026, 11)).toBe('2026-12');
    const bounds = getMonthBounds(2026, 1); // Feb 2026 (non-leap)
    expect(bounds.start).toBe('2026-02-01');
    expect(bounds.end).toBe('2026-02-28');
    expect(bounds.daysInMonth).toBe(28);
    expect(bounds.firstWeekday).toBe(0); // Sunday
  });

  it('shifts months across year boundaries cleanly', () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, monthIndex: 0 });
    expect(addMonths(2026, 11, 6)).toEqual({ year: 2027, monthIndex: 5 });
    expect(addMonths(2026, 0, -2)).toEqual({ year: 2025, monthIndex: 10 });
  });

  it('checks past dates and calculates signed day deltas', () => {
    expect(isPastDate('2026-12-30', '2026-12-31')).toBe(true);
    expect(isPastDate('2026-12-31', '2026-12-31')).toBe(false);
    expect(isPastDate('2027-01-01', '2026-12-31')).toBe(false);

    expect(daysUntil('2027-01-05', '2026-12-31')).toBe(5);
    expect(daysUntil('2026-12-31', '2026-12-31')).toBe(0);
    expect(daysUntil('2026-12-28', '2026-12-31')).toBe(-3);
  });
});
