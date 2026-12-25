import { describe, it, expect } from 'vitest';
import { upcoming, describeDays, isIsoDay, daysBetween, ordinal } from '@/lib/dates';

describe('upcoming', () => {
  it('finds the next yearly occurrence, counting today', () => {
    expect(upcoming('2018-10-12', true, '2026-09-30')).toEqual({ next: '2026-10-12', daysUntil: 12, years: 8, past: false });
    expect(upcoming('2018-10-12', true, '2026-10-12')).toMatchObject({ next: '2026-10-12', daysUntil: 0, years: 8 });
    expect(upcoming('2018-10-12', true, '2026-10-13')).toMatchObject({ next: '2027-10-12', years: 9 });
    // First time is still ahead: count down to it, never a phantom year before.
    expect(upcoming('2027-06-01', true, '2026-03-01')).toEqual({ next: '2027-06-01', daysUntil: 457, years: 0, past: false });
    expect(upcoming('2026-12-23', true, '2026-12-23')).toMatchObject({ next: '2026-12-23', daysUntil: 0, years: 0 });
  });

  it('handles 29 February on non-leap years', () => {
    expect(upcoming('2024-02-29', true, '2026-01-01').next).toBe('2026-02-28');
    expect(upcoming('2024-02-29', true, '2028-01-01').next).toBe('2028-02-29');
  });

  it('treats one-offs as fixed, marking the past', () => {
    expect(upcoming('2027-05-20', false, '2026-09-30')).toEqual({ next: '2027-05-20', daysUntil: 232, years: null, past: false });
    expect(upcoming('2026-09-01', false, '2026-09-30')).toMatchObject({ daysUntil: -29, past: true });
  });
});

describe('helpers', () => {
  it('describes day counts and validates dates', () => {
    expect(describeDays(0)).toBe('today');
    expect(describeDays(1)).toBe('tomorrow');
    expect(describeDays(5)).toBe('in 5 days');
    expect(describeDays(21)).toBe('in 3 weeks');
    expect(describeDays(95)).toBe('in 3 months');
    expect(describeDays(-3)).toBe('3 days ago');
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
    expect(isIsoDay('2026-02-30')).toBe(false);
    expect(isIsoDay('2026-2-3')).toBe(false);
    expect(isIsoDay('2026-02-03')).toBe(true);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st']);
  });
});
