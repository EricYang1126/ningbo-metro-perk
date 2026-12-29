import type { ResetPeriod } from '../types';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 返回本地时区日期键 YYYY-MM-DD（不使用 UTC toISOString） */
export function getLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** 返回本地时区月份键 YYYY-MM */
export function getLocalMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/** 返回本地时间对应的 ISO 8601 星期数字：1=周一 ... 7=周日 */
export function getIsoWeekday(date: Date = new Date()): number {
  const d = date.getDay();
  return d === 0 ? 7 : d;
}

/** 返回本地日期对应的 ISO 8601 周键 YYYY-Www，正确处理跨年周 */
export function getIsoWeekKey(date: Date = new Date()): string {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNr = (target.getDay() + 6) % 7; // Mon=0 .. Sun=6
  target.setDate(target.getDate() - dayNr + 3); // Nearest Thursday
  const isoYear = target.getFullYear();

  const firstThursday = new Date(isoYear, 0, 4);
  const firstDayNr = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNr + 3);

  const diffMs = target.getTime() - firstThursday.getTime();
  const week = 1 + Math.round(diffMs / 604800000);
  return `${isoYear}-W${pad2(week)}`;
}

/** 返回周期重置键 */
export function getResetKey(period: ResetPeriod, date: Date = new Date()): string {
  switch (period) {
    case 'daily':
      return getLocalDateKey(date);
    case 'weekly':
      return getIsoWeekKey(date);
    case 'monthly':
      return getLocalMonthKey(date);
    case 'none':
      return 'permanent';
  }
}

/** 返回本地当前时刻 HH:MM */
export function getLocalTimeHHMM(date: Date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** 计算某个 YYYY-MM-DD 距离 todayKey 的天数差（正数为未来，负数为已过期） */
export function diffDaysFromKey(targetDateKey: string, todayKey: string): number {
  const [ty, tm, td] = targetDateKey.split('-').map(Number);
  const [cy, cm, cd] = todayKey.split('-').map(Number);
  const tUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const cUtc = Date.UTC(cy, (cm || 1) - 1, cd || 1);
  return Math.round((tUtc - cUtc) / 86400000);
}

/** 判断两个日期之间的 90 分钟倒计时剩余秒数 */
export const TRANSFER_WINDOW_MS = 90 * 60 * 1000;

export function getTransferRemainingMs(startedAt: number | null, nowMs: number = Date.now()): number {
  if (!startedAt) return 0;
  return Math.max(0, startedAt + TRANSFER_WINDOW_MS - nowMs);
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${pad2(mins)}:${pad2(secs)}`;
}

/** 友好格式化日期时间（用于台账列表） */
export function formatLogTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 统计指定月份内匹配 workdays (1=周一..7=周日) 的天数 */
export function countWorkdaysInMonth(year: number, month1Based: number, workdays: number[]): number {
  const set = new Set(workdays);
  const daysInMonth = new Date(year, month1Based, 0).getDate();
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const weekday = getIsoWeekday(new Date(year, month1Based - 1, day));
    if (set.has(weekday)) count++;
  }
  return count;
}

/** 判断某个 Perk 在今天是否应当提醒领券/查看 */
export function isPerkDueToday(
  perk: {
    enabled: boolean;
    needsClaim: boolean;
    period: ResetPeriod;
    claimReminderDays?: number[];
    monthlyDay?: number;
    expiresAt?: string;
  },
  date: Date = new Date()
): boolean {
  if (!perk.enabled || !perk.needsClaim) return false;
  const todayKey = getLocalDateKey(date);
  if (perk.expiresAt && diffDaysFromKey(perk.expiresAt, todayKey) < 0) return false;

  if (perk.period === 'monthly' && perk.monthlyDay) {
    return date.getDate() === perk.monthlyDay;
  }
  if (perk.claimReminderDays && perk.claimReminderDays.length > 0) {
    return perk.claimReminderDays.includes(getIsoWeekday(date));
  }
  return perk.period === 'daily' || perk.period === 'weekly';
}
