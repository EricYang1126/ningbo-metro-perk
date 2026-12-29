import type { Perk, Settings } from '../types';
import { pad2 } from './date';
import { formatRuleSummary } from './calc';

const ICS_WEEKDAYS: Record<number, string> = {
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
  7: 'SU',
};

export interface IcsReminderItem {
  id: string;
  title: string;
  description: string;
  timeHHMM: string;
  durationMinutes?: number;
  rrule: string;
  alarmMinutesBefore?: number;
}

/** RFC 5545 文本转义 */
export function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * RFC 5545 按 75 UTF-8 字节折行，确保不劈开多字节中文字符
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      limit = 75;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n');
}

function formatDtStartLocal(date: Date, timeHHMM: string): string {
  const [hh, mm] = timeHHMM.split(':').map((x) => Number(x) || 0);
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(hh)}${pad2(mm)}00`;
}

function formatDtEndLocal(date: Date, timeHHMM: string, durationMinutes: number): string {
  const [hh, mm] = timeHHMM.split(':').map((x) => Number(x) || 0);
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hh, mm + durationMinutes, 0);
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
}

function formatDtStampUtc(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(
    date.getUTCHours()
  )}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

/** 从通勤设置和已选渠道构造可导出的提醒列表 */
export function buildReminderItems(
  settings: Settings,
  perks: Perk[],
  options: {
    includeMorning: boolean;
    includeEvening: boolean;
    selectedPerkIds: string[];
  }
): IcsReminderItem[] {
  const items: IcsReminderItem[] = [];
  const workdayByDay =
    settings.workdays.length > 0
      ? settings.workdays
          .slice()
          .sort((a, b) => a - b)
          .map((d) => ICS_WEEKDAYS[d])
          .filter(Boolean)
          .join(',')
      : 'MO,TU,WE,TH,FR';
  const routeSuffix =
    settings.originStation && settings.destStation
      ? `（${settings.originStation} → ${settings.destStation}）`
      : '';

  if (options.includeMorning) {
    items.push({
      id: 'commute-morning',
      title: '宁波地铁早通勤 · 先看今天刷哪个码',
      description: `打开「甬铁省省」查看今日最优立减渠道${routeSuffix}。单程参考票价 ¥${settings.singleFare.toFixed(2)}。`,
      timeHHMM: settings.morningCommuteTime,
      durationMinutes: 15,
      rrule: `FREQ=WEEKLY;BYDAY=${workdayByDay}`,
      alarmMinutesBefore: 5,
    });
  }

  if (options.includeEvening) {
    const revSuffix =
      settings.originStation && settings.destStation
        ? `（${settings.destStation} → ${settings.originStation}）`
        : '';
    items.push({
      id: 'commute-evening',
      title: '宁波地铁晚通勤 · 记得用立减/换乘',
      description: `下班进站前打开「甬铁省省」确认剩余额度${revSuffix}。换乘公交记得开启 90 分钟倒计时。`,
      timeHHMM: settings.eveningCommuteTime,
      durationMinutes: 15,
      rrule: `FREQ=WEEKLY;BYDAY=${workdayByDay}`,
      alarmMinutesBefore: 5,
    });
  }

  const idSet = new Set(options.selectedPerkIds);
  for (const perk of perks) {
    if (!idSet.has(perk.id) || !perk.claimReminderTime) continue;

    let rrule = 'FREQ=DAILY';
    if (perk.period === 'monthly') {
      const mDay = Math.min(28, Math.max(1, perk.monthlyDay || 1));
      rrule = `FREQ=MONTHLY;BYMONTHDAY=${mDay}`;
    } else if (perk.claimReminderDays && perk.claimReminderDays.length > 0) {
      const byDay = perk.claimReminderDays
        .slice()
        .sort((a, b) => a - b)
        .map((d) => ICS_WEEKDAYS[d])
        .filter(Boolean)
        .join(',');
      rrule = `FREQ=WEEKLY;BYDAY=${byDay}`;
    } else if (perk.period === 'weekly') {
      rrule = 'FREQ=WEEKLY;BYDAY=MO';
    }

    items.push({
      id: `perk-${perk.id}`,
      title: `领券提醒：${perk.name}`,
      description: `优惠规则：${formatRuleSummary(perk)}\n操作路径：${perk.entryPath}${perk.notes ? `\n备注：${perk.notes}` : ''}`,
      timeHHMM: perk.claimReminderTime,
      durationMinutes: 10,
      rrule,
      alarmMinutesBefore: 5,
    });
  }

  return items;
}

/** 生成符合 RFC 5545 的 .ics 日历字符串（CRLF 换行） */
export function generateIcs(items: IcsReminderItem[], now: Date = new Date()): string {
  const dtStamp = formatDtStampUtc(now);
  const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ningbo Metro Perk//YongTieShengSheng//ZH-CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:甬铁省省 · 宁波地铁薅羊毛提醒',
    'X-WR-TIMEZONE:Asia/Shanghai',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Shanghai',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'TZNAME:CST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const item of items) {
    const duration = item.durationMinutes ?? 10;
    const alarmMin = item.alarmMinutesBefore ?? 5;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${item.id}@ningbo-metro-perk.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Asia/Shanghai:${formatDtStartLocal(startDate, item.timeHHMM)}`,
      `DTEND;TZID=Asia/Shanghai:${formatDtEndLocal(startDate, item.timeHHMM, duration)}`,
      `RRULE:${item.rrule}`,
      foldIcsLine(`SUMMARY:${escapeIcsText(item.title)}`),
      foldIcsLine(`DESCRIPTION:${escapeIcsText(item.description)}`),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      foldIcsLine(`DESCRIPTION:${escapeIcsText(item.title)}`),
      `TRIGGER:-PT${alarmMin}M`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
