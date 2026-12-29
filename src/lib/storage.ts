import type { AppState, Perk, RideLog, Settings } from '../types';
import { createDefaultState } from '../data/presets';
import { getResetKey } from './date';
import { formatYuan } from './calc';
import { restoreFare, validFare } from './fare';

export const STORAGE_KEY = 'ningbo-metro-perk:v1';

/**
 * 跨天/跨周/跨月自动重置渠道的已用次数与领券打卡状态，
 * 但绝不删除历史省钱台账 logs。
 */
export function applyPeriodResets(perks: Perk[], now: Date = new Date()): Perk[] {
  let changed = false;
  const next = perks.map((perk) => {
    const expectedKey = getResetKey(perk.period, now);
    if (perk.lastResetKey === expectedKey) return perk;
    changed = true;
    return {
      ...perk,
      usedCount: 0,
      claimedToday: false,
      lastResetKey: expectedKey,
    };
  });
  return changed ? next : perks;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidPerk(v: unknown): v is Perk {
  if (!isRecord(v)) return false;
  return (
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.category === 'string' &&
    typeof v.enabled === 'boolean' &&
    (v.discountType === 'fixed' || v.discountType === 'percent') &&
    typeof v.discountValue === 'number' &&
    typeof v.minFare === 'number' &&
    typeof v.period === 'string' &&
    typeof v.quotaLimit === 'number' &&
    typeof v.usedCount === 'number' &&
    typeof v.claimedToday === 'boolean' &&
    typeof v.needsClaim === 'boolean' &&
    typeof v.entryPath === 'string' &&
    typeof v.notes === 'string' &&
    typeof v.lastResetKey === 'string'
  );
}

function isValidLog(v: unknown): v is RideLog {
  if (!isRecord(v)) return false;
  return (
    typeof v.id === 'string' &&
    typeof v.timestamp === 'string' &&
    typeof v.dateKey === 'string' &&
    typeof v.monthKey === 'string' &&
    typeof v.perkName === 'string' &&
    typeof v.originalFare === 'number' &&
    typeof v.discountAmount === 'number' &&
    typeof v.paidAmount === 'number' &&
    typeof v.routeLabel === 'string'
  );
}

function sanitizeSettings(raw: unknown, fallback: Settings): Settings {
  if (!isRecord(raw)) return fallback;
  const routeFares = isRecord(raw.routeFares)
    ? Object.fromEntries(Object.entries(raw.routeFares).filter(
        (entry): entry is [string, number] =>
          /^[a-z0-9-]+:[a-z0-9-]+$/.test(entry[0]) && validFare(entry[1])
      ))
    : undefined;
  return restoreFare({
    routeFares,
    singleFare:
      validFare(raw.singleFare)
        ? raw.singleFare
        : fallback.singleFare,
    ridesPerDay:
      typeof raw.ridesPerDay === 'number' && raw.ridesPerDay >= 1
        ? Math.min(6, Math.round(raw.ridesPerDay))
        : fallback.ridesPerDay,
    workdays: Array.isArray(raw.workdays)
      ? raw.workdays.filter((d): d is number => typeof d === 'number' && d >= 1 && d <= 7)
      : fallback.workdays,
    originStation:
      typeof raw.originStation === 'string' ? raw.originStation : fallback.originStation,
    destStation: typeof raw.destStation === 'string' ? raw.destStation : fallback.destStation,
    inlineJourney: raw.inlineJourney === true,
    morningCommuteTime:
      typeof raw.morningCommuteTime === 'string'
        ? raw.morningCommuteTime
        : fallback.morningCommuteTime,
    eveningCommuteTime:
      typeof raw.eveningCommuteTime === 'string'
        ? raw.eveningCommuteTime
        : fallback.eveningCommuteTime,
    notificationsEnabled:
      typeof raw.notificationsEnabled === 'boolean'
        ? raw.notificationsEnabled
        : fallback.notificationsEnabled,
    lastNotifiedMap: isRecord(raw.lastNotifiedMap)
      ? Object.fromEntries(
          Object.entries(raw.lastNotifiedMap).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
          )
        )
      : {},
  });
}

export function loadState(now: Date = new Date()): AppState {
  const fallback = createDefaultState(now);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return fallback;

    const perks = Array.isArray(parsed.perks)
      ? parsed.perks.filter(isValidPerk)
      : fallback.perks;
    const logs = Array.isArray(parsed.logs) ? parsed.logs.filter(isValidLog) : [];
    const settings = sanitizeSettings(parsed.settings, fallback.settings);
    const timerRaw = isRecord(parsed.transferTimer) ? parsed.transferTimer.startedAt : null;

    return {
      version: 1,
      perks: applyPeriodResets(perks.length > 0 ? perks : fallback.perks, now),
      logs,
      settings,
      transferTimer: {
        startedAt: typeof timerRaw === 'number' ? timerRaw : null,
      },
    };
  } catch {
    return fallback;
  }
}

export function saveState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 隐私模式或存储空间满时静默忽略
  }
}

export function exportBackupJson(state: AppState): string {
  return JSON.stringify(
    {
      ...state,
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

/** 导入并校验 JSON 备份字符串，格式不合法时抛出友好中文错误 */
export function importBackupJson(raw: string, now: Date = new Date()): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式，请检查后重试。');
  }

  if (!isRecord(parsed)) {
    throw new Error('备份内容格式不正确，缺少顶层对象。');
  }
  if (parsed.version !== 1) {
    throw new Error('不支持的备份版本，请选择由「甬铁省省」导出的备份文件。');
  }
  if (!Array.isArray(parsed.perks) || !parsed.perks.every(isValidPerk)) {
    throw new Error('备份中的渠道规则数据不完整或格式有误。');
  }
  if (!Array.isArray(parsed.logs) || !parsed.logs.every(isValidLog)) {
    throw new Error('备份中的省钱台账记录格式有误。');
  }

  const defaults = createDefaultState(now);
  const timerRaw = isRecord(parsed.transferTimer) ? parsed.transferTimer.startedAt : null;

  return {
    version: 1,
    perks: applyPeriodResets(parsed.perks, now),
    logs: parsed.logs,
    // 恢复备份不自动向第三方发送其他设备保存的通勤路线。
    settings: { ...sanitizeSettings(parsed.settings, defaults.settings), inlineJourney: false },
    transferTimer: {
      startedAt: typeof timerRaw === 'number' ? timerRaw : null,
    },
  };
}

function escapeCsvCell(value: string): string {
  const needsQuote = /[",\r\n]/.test(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return needsQuote ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** 导出带 UTF-8 BOM 的 CSV 台账，Excel 打开中文不乱码 */
export function exportLedgerCsv(logs: RideLog[]): string {
  const header = ['日期', '时间', '路线', '渠道', '原价(元)', '立减(元)', '实付(元)', '备注'];
  const rows = logs.map((log) => {
    const d = new Date(log.timestamp);
    const timeStr = Number.isNaN(d.getTime())
      ? ''
      : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return [
      log.dateKey,
      timeStr,
      log.routeLabel,
      log.perkName,
      formatYuan(log.originalFare),
      formatYuan(log.discountAmount),
      formatYuan(log.paidAmount),
      log.note ?? '',
    ]
      .map((cell) => escapeCsvCell(String(cell)))
      .join(',');
  });
  return `\uFEFF${[header.join(','), ...rows].join('\r\n')}\r\n`;
}
