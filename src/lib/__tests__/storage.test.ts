import { describe, expect, it } from 'vitest';
import { applyPeriodResets, exportBackupJson, exportLedgerCsv, importBackupJson } from '../storage';
import { createDefaultState } from '../../data/presets';

describe('storage utils', () => {
  it('resets usedCount and claimedToday on period rollover while keeping permanent perks', () => {
    const dec29 = new Date(2026, 11, 29);
    const state = createDefaultState(dec29);
    const mutated = state.perks.map((p) => ({ ...p, usedCount: 2, claimedToday: true }));

    // Next day, same week (2026-12-30, 2026-W53, 2026-12)
    const dec30 = new Date(2026, 11, 30);
    const afterDay = applyPeriodResets(mutated, dec30);
    expect(afterDay.find((p) => p.period === 'daily')?.usedCount).toBe(0);
    expect(afterDay.find((p) => p.period === 'daily')?.claimedToday).toBe(false);
    expect(afterDay.find((p) => p.period === 'weekly')?.usedCount).toBe(2);
    expect(afterDay.find((p) => p.period === 'monthly')?.usedCount).toBe(2);
    expect(afterDay.find((p) => p.period === 'none')?.usedCount).toBe(2);

    // Next month & next ISO week (2027-01-04 is Monday of 2027-W01)
    const jan4 = new Date(2027, 0, 4);
    const afterMonth = applyPeriodResets(afterDay, jan4);
    expect(afterMonth.find((p) => p.period === 'weekly')?.usedCount).toBe(0);
    expect(afterMonth.find((p) => p.period === 'monthly')?.usedCount).toBe(0);
    expect(afterMonth.find((p) => p.period === 'none')?.usedCount).toBe(2);
  });

  it('round-trips backup JSON and preserves logs across reset', () => {
    const dec29 = new Date(2026, 11, 29);
    const state = createDefaultState(dec29);
    state.logs.push({
      id: 'l1',
      timestamp: dec29.toISOString(),
      dateKey: '2026-12-29',
      monthKey: '2026-12',
      perkId: 'preset-unionpay-uhui',
      perkName: '云闪付「U惠甬城」地铁券',
      category: 'unionpay',
      originalFare: 4,
      discountAmount: 1.99,
      paidAmount: 2.01,
      routeLabel: '早通勤',
    });
    const json = exportBackupJson(state);
    const imported = importBackupJson(json, new Date(2027, 0, 4));
    expect(imported.logs).toHaveLength(1);
    expect(imported.perks.find((p) => p.id === 'preset-unionpay-uhui')?.usedCount).toBe(0);
  });

  it('rejects invalid backup JSON with friendly error messages', () => {
    expect(() => importBackupJson('{bad')).toThrow('JSON');
    expect(() => importBackupJson(JSON.stringify({ version: 2 }))).toThrow('版本');
  });

  it('exports CSV with UTF-8 BOM and proper escaping', () => {
    const csv = exportLedgerCsv([
      {
        id: '1',
        timestamp: '2026-12-29T08:05:00Z',
        dateKey: '2026-12-29',
        monthKey: '2026-12',
        perkId: 'p1',
        perkName: '测试,"活动"',
        category: 'custom',
        originalFare: 4,
        discountAmount: 1.5,
        paidAmount: 2.5,
        routeLabel: '早通勤',
        note: '=cmd',
      },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"测试,""活动"""');
    expect(csv).toContain("'=cmd");
  });
});
