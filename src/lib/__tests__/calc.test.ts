import { describe, expect, it } from 'vitest';
import {
  computeDiscount,
  formatRuleSummary,
  recommendBestPerk,
  summarizeLogs,
} from '../calc';
import type { Perk, RideLog } from '../../types';

function makePerk(overrides: Partial<Perk>): Perk {
  return {
    id: 'p1',
    name: '测试活动',
    category: 'unionpay',
    enabled: true,
    discountType: 'fixed',
    discountValue: 1.99,
    minFare: 2,
    period: 'weekly',
    quotaLimit: 2,
    usedCount: 0,
    claimedToday: true,
    needsClaim: false,
    entryPath: '测试路径',
    notes: '',
    lastResetKey: '2026-W53',
    ...overrides,
  };
}

describe('calc utils', () => {
  it('computes fixed discount with min fare and clamping', () => {
    const perk = makePerk({ discountValue: 5, minFare: 2 });
    expect(computeDiscount(perk, 4)).toEqual({
      eligible: true,
      discountAmount: 4,
      paidAmount: 0,
    });
    expect(computeDiscount(perk, 1.5).eligible).toBe(false);
  });

  it('computes percent discount with optional cap', () => {
    const perk = makePerk({
      discountType: 'percent',
      discountValue: 0.95,
      minFare: 0,
    });
    expect(computeDiscount(perk, 4)).toEqual({
      eligible: true,
      discountAmount: 0.2,
      paidAmount: 3.8,
    });

    const capped = makePerk({
      discountType: 'percent',
      discountValue: 0.5,
      minFare: 0,
      maxDiscount: 2,
    });
    expect(computeDiscount(capped, 10)).toEqual({
      eligible: true,
      discountAmount: 2,
      paidAmount: 8,
    });
  });

  it('marks expired perks ineligible', () => {
    const expired = makePerk({ expiresAt: '2026-12-28' });
    expect(computeDiscount(expired, 4, '2026-12-29')).toMatchObject({
      eligible: false,
      discountAmount: 0,
    });
  });

  it('recommends best perk with deterministic tie-breakers', () => {
    const monthly = makePerk({
      id: 'monthly',
      name: '月度满减',
      discountValue: 1.99,
      period: 'monthly',
      quotaLimit: 5,
    });
    const weekly = makePerk({
      id: 'weekly',
      name: '周度满减',
      discountValue: 1.99,
      period: 'weekly',
      quotaLimit: 2,
    });
    const unclaimedHigher = makePerk({
      id: 'unclaimed',
      name: '高额未领',
      discountValue: 2.5,
      needsClaim: true,
      claimedToday: false,
    });
    const exhausted = makePerk({
      id: 'exhausted',
      name: '已用完',
      discountValue: 3.5,
      quotaLimit: 1,
      usedCount: 1,
    });

    // Weekly beats monthly when same discount; unclaimed higher still wins on saving value; exhausted ignored
    expect(recommendBestPerk([monthly, weekly], 4, '2026-12-29')?.perk.id).toBe('weekly');
    expect(recommendBestPerk([monthly, weekly, unclaimedHigher, exhausted], 4, '2026-12-29')?.perk.id).toBe(
      'unclaimed'
    );
  });

  it('formats rule summary cleanly', () => {
    expect(formatRuleSummary(makePerk({ discountType: 'fixed', minFare: 2, discountValue: 1.99 }))).toBe(
      '满 ¥2 减 ¥1.99'
    );
    expect(formatRuleSummary(makePerk({ discountType: 'percent', discountValue: 0.95 }))).toBe(
      '9.5 折'
    );
  });

  it('summarizes ride logs and category breakdown', () => {
    const logs: RideLog[] = [
      {
        id: '1',
        timestamp: '2026-12-29T08:00:00Z',
        dateKey: '2026-12-29',
        monthKey: '2026-12',
        perkId: 'u1',
        perkName: '云闪付',
        category: 'unionpay',
        originalFare: 4,
        discountAmount: 2,
        paidAmount: 2,
        routeLabel: '早通勤',
      },
      {
        id: '2',
        timestamp: '2026-12-29T18:00:00Z',
        dateKey: '2026-12-29',
        monthKey: '2026-12',
        perkId: 'e1',
        perkName: '数币',
        category: 'ecny',
        originalFare: 4,
        discountAmount: 1,
        paidAmount: 3,
        routeLabel: '晚通勤',
      },
    ];
    const summary = summarizeLogs(logs);
    expect(summary.rideCount).toBe(2);
    expect(summary.totalOriginal).toBe(8);
    expect(summary.totalDiscount).toBe(3);
    expect(summary.totalPaid).toBe(5);
    expect(summary.effectiveRate).toBe(0.63);
    expect(summary.byCategory[0]).toMatchObject({ category: 'unionpay', saved: 2, share: 67 });
  });
});
