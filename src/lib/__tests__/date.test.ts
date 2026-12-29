import { describe, expect, it } from 'vitest';
import {
  countWorkdaysInMonth,
  diffDaysFromKey,
  formatCountdown,
  getIsoWeekKey,
  getLocalDateKey,
  getLocalMonthKey,
  getResetKey,
  isPerkDueToday,
} from '../date';

describe('date utils', () => {
  it('formats local date and month keys without UTC shifting', () => {
    const d = new Date(2026, 11, 29, 0, 15, 0); // 2026-12-29 00:15 local
    expect(getLocalDateKey(d)).toBe('2026-12-29');
    expect(getLocalMonthKey(d)).toBe('2026-12');
  });

  it('computes ISO week keys across year boundaries', () => {
    // 2026-12-31 is Thursday, so 2026-12-29..2027-01-03 belong to 2026-W53
    expect(getIsoWeekKey(new Date(2026, 11, 29))).toBe('2026-W53');
    expect(getIsoWeekKey(new Date(2027, 0, 1))).toBe('2026-W53');
    expect(getIsoWeekKey(new Date(2027, 0, 4))).toBe('2027-W01');
  });

  it('returns correct reset keys per period', () => {
    const d = new Date(2026, 11, 29);
    expect(getResetKey('daily', d)).toBe('2026-12-29');
    expect(getResetKey('weekly', d)).toBe('2026-W53');
    expect(getResetKey('monthly', d)).toBe('2026-12');
    expect(getResetKey('none', d)).toBe('permanent');
  });

  it('counts workdays in month accurately', () => {
    // December 2026 has 23 Mon-Fri weekdays
    expect(countWorkdaysInMonth(2026, 12, [1, 2, 3, 4, 5])).toBe(23);
  });

  it('computes day diffs and countdown formatting', () => {
    expect(diffDaysFromKey('2026-12-31', '2026-12-29')).toBe(2);
    expect(diffDaysFromKey('2026-12-28', '2026-12-29')).toBe(-1);
    expect(formatCountdown(90 * 60 * 1000)).toBe('90:00');
    expect(formatCountdown(65 * 1000)).toBe('01:05');
    expect(formatCountdown(0)).toBe('00:00');
  });

  it('evaluates whether a perk is due today', () => {
    const tue = new Date(2026, 11, 29); // Tuesday
    expect(
      isPerkDueToday(
        {
          enabled: true,
          needsClaim: true,
          period: 'weekly',
          claimReminderDays: [1, 3, 5],
        },
        tue
      )
    ).toBe(false);
    expect(
      isPerkDueToday(
        {
          enabled: true,
          needsClaim: true,
          period: 'weekly',
          claimReminderDays: [1, 2, 3],
        },
        tue
      )
    ).toBe(true);
    expect(
      isPerkDueToday(
        {
          enabled: true,
          needsClaim: true,
          period: 'monthly',
          monthlyDay: 29,
        },
        tue
      )
    ).toBe(true);
  });
});
