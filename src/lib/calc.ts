import type { Perk, PerkCategory, ResetPeriod, RideLog } from '../types';
import { diffDaysFromKey } from './date';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatYuan(value: number): string {
  return roundMoney(value).toFixed(2);
}

export function isPerkExpired(perk: Perk, todayKey: string): boolean {
  if (!perk.expiresAt) return false;
  return diffDaysFromKey(perk.expiresAt, todayKey) < 0;
}

/** 返回当前周期剩余可用次数；null 表示不限次数 */
export function getRemainingQuota(perk: Perk): number | null {
  if (perk.quotaLimit <= 0) return null;
  return Math.max(0, perk.quotaLimit - perk.usedCount);
}

export interface DiscountResult {
  eligible: boolean;
  reason?: string;
  discountAmount: number;
  paidAmount: number;
}

/** 计算某个渠道在指定原价下的实付和立减金额 */
export function computeDiscount(perk: Perk, fare: number, todayKey?: string): DiscountResult {
  const safeFare = Math.max(0, roundMoney(fare));
  if (todayKey && isPerkExpired(perk, todayKey)) {
    return { eligible: false, reason: '已过期', discountAmount: 0, paidAmount: safeFare };
  }
  if (safeFare < perk.minFare) {
    return {
      eligible: false,
      reason: `未满 ¥${formatYuan(perk.minFare)}`,
      discountAmount: 0,
      paidAmount: safeFare,
    };
  }

  let rawDiscount = 0;
  if (perk.discountType === 'fixed') {
    rawDiscount = Math.max(0, perk.discountValue);
  } else {
    // discountValue 如 0.95 表示 95 折，立减 5%
    const rate = Math.min(1, Math.max(0, perk.discountValue));
    rawDiscount = safeFare * (1 - rate);
    if (perk.maxDiscount !== undefined && perk.maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, perk.maxDiscount);
    }
  }

  const discountAmount = Math.min(safeFare, Math.max(0, roundMoney(rawDiscount)));
  const paidAmount = roundMoney(safeFare - discountAmount);
  return { eligible: true, discountAmount, paidAmount };
}

const PERIOD_SCARCITY: Record<ResetPeriod, number> = {
  daily: 4,
  weekly: 3,
  monthly: 2,
  none: 1,
};

export interface Recommendation {
  perk: Perk;
  discountAmount: number;
  paidAmount: number;
}

/**
 * 为本次进站推荐最优可用渠道：
 * 1. 仅限启用、未过期、符合票价门槛、且还有剩余额度的渠道
 * 2. 优先省钱金额最高
 * 3. 金额相同时：先用「无需领券 / 已领券」→ 再按即将过期优先 → 周期稀缺度 (日>周>月>长期) → 剩余次数更少优先
 */
export function recommendBestPerk(
  perks: Perk[],
  fare: number,
  todayKey: string
): Recommendation | null {
  const candidates: Array<{
    perk: Perk;
    discountAmount: number;
    paidAmount: number;
    ready: number;
    daysLeft: number;
    scarcity: number;
    remaining: number;
  }> = [];

  for (const perk of perks) {
    if (!perk.enabled) continue;
    const remaining = getRemainingQuota(perk);
    if (remaining !== null && remaining <= 0) continue;

    const result = computeDiscount(perk, fare, todayKey);
    if (!result.eligible || result.discountAmount <= 0) continue;

    const ready = !perk.needsClaim || perk.claimedToday ? 1 : 0;
    const daysLeft = perk.expiresAt ? diffDaysFromKey(perk.expiresAt, todayKey) : Number.POSITIVE_INFINITY;

    candidates.push({
      perk,
      discountAmount: result.discountAmount,
      paidAmount: result.paidAmount,
      ready,
      daysLeft,
      scarcity: PERIOD_SCARCITY[perk.period],
      remaining: remaining ?? Number.POSITIVE_INFINITY,
    });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.discountAmount !== a.discountAmount) return b.discountAmount - a.discountAmount;
    if (b.ready !== a.ready) return b.ready - a.ready;
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    if (b.scarcity !== a.scarcity) return b.scarcity - a.scarcity;
    if (a.remaining !== b.remaining) return a.remaining - b.remaining;
    return a.perk.name.localeCompare(b.perk.name, 'zh-CN');
  });

  const best = candidates[0];
  return {
    perk: best.perk,
    discountAmount: best.discountAmount,
    paidAmount: best.paidAmount,
  };
}

export function formatRuleSummary(perk: Perk): string {
  if (perk.discountType === 'fixed') {
    if (perk.minFare > 0) {
      return `满 ¥${stripTrailingZeros(perk.minFare)} 减 ¥${stripTrailingZeros(perk.discountValue)}`;
    }
    return `立减 ¥${stripTrailingZeros(perk.discountValue)}`;
  }
  const zhe = stripTrailingZeros(roundMoney(perk.discountValue * 10));
  const capText =
    perk.maxDiscount && perk.maxDiscount > 0 ? `（封顶 ¥${stripTrailingZeros(perk.maxDiscount)}）` : '';
  return `${zhe} 折${capText}`;
}

export function stripTrailingZeros(n: number): string {
  return String(roundMoney(n));
}

export interface CategoryBreakdownItem {
  category: PerkCategory | 'none';
  saved: number;
  count: number;
  share: number;
}

export interface LogSummary {
  rideCount: number;
  totalOriginal: number;
  totalDiscount: number;
  totalPaid: number;
  /** 如 0.62 表示综合 6.2 折 */
  effectiveRate: number;
  byCategory: CategoryBreakdownItem[];
}

export function summarizeLogs(logs: RideLog[]): LogSummary {
  let totalOriginal = 0;
  let totalDiscount = 0;
  let totalPaid = 0;
  const catMap = new Map<PerkCategory | 'none', { saved: number; count: number }>();

  for (const log of logs) {
    totalOriginal += log.originalFare;
    totalDiscount += log.discountAmount;
    totalPaid += log.paidAmount;
    const prev = catMap.get(log.category) ?? { saved: 0, count: 0 };
    catMap.set(log.category, {
      saved: roundMoney(prev.saved + log.discountAmount),
      count: prev.count + 1,
    });
  }

  totalOriginal = roundMoney(totalOriginal);
  totalDiscount = roundMoney(totalDiscount);
  totalPaid = roundMoney(totalPaid);

  const effectiveRate = totalOriginal > 0 ? roundMoney(totalPaid / totalOriginal) : 1;

  const byCategory: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([category, info]) => ({
      category,
      saved: info.saved,
      count: info.count,
      share: totalDiscount > 0 ? Math.round((info.saved / totalDiscount) * 100) : 0,
    }))
    .sort((a, b) => b.saved - a.saved || b.count - a.count);

  return {
    rideCount: logs.length,
    totalOriginal,
    totalDiscount,
    totalPaid,
    effectiveRate,
    byCategory,
  };
}
