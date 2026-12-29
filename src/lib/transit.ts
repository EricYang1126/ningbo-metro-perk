import { getIsoWeekday, pad2 } from './date';

export interface RouteLegSchedule {
  id: string;
  line: '10号线' | '7号线';
  lineColor: string;
  from: string;
  to: string;
  directionLabel: string;
  /** 首班车 HH:MM（10号线目前使用始发站参考时间，支持用户填写站台实测） */
  firstTrain: string;
  /** 末班车 HH:MM */
  lastTrain: string;
  /** 是否为始发站参考时间（未填站台精确时间时用于显示说明） */
  isTerminalRef?: boolean;
  /** 工作日高峰发车间隔（分钟） */
  weekdayPeakInterval: number;
  /** 工作日平峰发车间隔（分钟） */
  weekdayOffPeakInterval: number;
  /** 双休日发车间隔（分钟） */
  weekendInterval: number;
  /** 低峰时段（例如 20:00 后）发车间隔（分钟） */
  lateInterval?: number;
  /** 站点特色提示（如直快停靠说明） */
  tip: string;
}

export type ServicePhase = 'before_first' | 'operating' | 'ending_soon' | 'ended';

export interface LegStatus {
  phase: ServicePhase;
  intervalMinutes: number;
  periodLabel: string;
  /** 距末班车的剩余分钟数（负数表示已过末班车） */
  minutesToLast: number;
  /** 距首班车的剩余分钟数（仅在首班前有意义） */
  minutesToFirst: number;
  /** 基于基准时刻或间隔推算的下一班显示文案 */
  nextTrainText: string;
  /** 下一班参考时刻（HH:MM），仅在有锚点时刻或首班前返回 */
  nextTrainClock: string | null;
}

export interface RouteAnchorOverrides {
  /** key = leg.id, value = HH:MM（用户实测的某趟发车时刻或精确首班） */
  [legId: string]: string;
}

export const DEFAULT_COMMUTE_LEGS: Record<'outbound' | 'inbound', RouteLegSchedule[]> = {
  outbound: [
    {
      id: 'l10-xiaolin-luoxing',
      line: '10号线',
      lineColor: '#0284C7',
      from: '逍林',
      to: '骆兴',
      directionLabel: '往孔浦方向',
      firstTrain: '06:30',
      lastTrain: '21:20',
      isTerminalRef: true,
      weekdayPeakInterval: 12,
      weekdayOffPeakInterval: 12,
      weekendInterval: 10,
      tip: '逍林站仅停常规列车（约 10–12 分钟一班）；始发站参考 06:30–21:20',
    },
    {
      id: 'l7-luoxing-wantou',
      line: '7号线',
      lineColor: '#D97706',
      from: '骆兴',
      to: '湾头',
      directionLabel: '往云龙方向',
      firstTrain: '06:28',
      lastTrain: '22:13',
      isTerminalRef: false,
      weekdayPeakInterval: 6,
      weekdayOffPeakInterval: 8,
      weekendInterval: 8,
      lateInterval: 10,
      tip: '骆兴站换乘 7 号线，高峰约 6 分钟 / 平峰约 8 分钟 / 低峰约 10 分钟',
    },
  ],
  inbound: [
    {
      id: 'l7-wantou-luoxing',
      line: '7号线',
      lineColor: '#D97706',
      from: '湾头',
      to: '骆兴',
      directionLabel: '往俞范方向',
      firstTrain: '06:02',
      lastTrain: '22:37',
      isTerminalRef: false,
      weekdayPeakInterval: 6,
      weekdayOffPeakInterval: 8,
      weekendInterval: 8,
      lateInterval: 10,
      tip: '湾头站上车往俞范方向，注意 10 号线末班较早（参考 21:20 始发）',
    },
    {
      id: 'l10-luoxing-xiaolin',
      line: '10号线',
      lineColor: '#0284C7',
      from: '骆兴',
      to: '逍林',
      directionLabel: '往潮塘方向',
      firstTrain: '06:30',
      lastTrain: '21:20',
      isTerminalRef: true,
      weekdayPeakInterval: 12,
      weekdayOffPeakInterval: 12,
      weekendInterval: 10,
      tip: '直快列车虽停骆兴但不停逍林，返程请看清「常规列车」勿误乘直快',
    },
  ],
};

export function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
}

function isPeakTime(minutesOfDay: number): boolean {
  // 工作日早高峰 07:00-09:00，晚高峰 17:00-19:00
  return (
    (minutesOfDay >= 7 * 60 && minutesOfDay < 9 * 60) ||
    (minutesOfDay >= 17 * 60 && minutesOfDay < 19 * 60)
  );
}

/**
 * 计算某一段线路在当前时刻的运行状态与预计下一班信息。
 * 若用户录入了该站实测发车锚点时刻（anchorHHMM），则按 interval 精确推算下一班时刻；
 * 否则仅显示计划发车间隔与首末班倒计时，避免虚构精确到分的时间。
 */
export function computeLegStatus(
  leg: RouteLegSchedule,
  now: Date,
  anchorHHMM?: string
): LegStatus {
  const weekday = getIsoWeekday(now);
  const isWeekend = weekday >= 6;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const firstMin = parseHHMMToMinutes(leg.firstTrain);
  const lastMin = parseHHMMToMinutes(leg.lastTrain);
  const minutesToFirst = firstMin - nowMin;
  const minutesToLast = lastMin - nowMin;

  let intervalMinutes = leg.weekdayOffPeakInterval;
  let periodLabel = '工作日平峰';

  if (isWeekend) {
    intervalMinutes = leg.weekendInterval;
    periodLabel = '双休日';
  } else if (isPeakTime(nowMin)) {
    intervalMinutes = leg.weekdayPeakInterval;
    periodLabel = '工作日高峰';
  } else if (leg.lateInterval && nowMin >= 20 * 60) {
    intervalMinutes = leg.lateInterval;
    periodLabel = '晚间低峰';
  }

  let phase: ServicePhase = 'operating';
  if (nowMin < firstMin) {
    phase = 'before_first';
  } else if (nowMin > lastMin) {
    phase = 'ended';
  } else if (minutesToLast <= 45) {
    phase = 'ending_soon';
  }

  if (phase === 'before_first') {
    return {
      phase,
      intervalMinutes,
      periodLabel,
      minutesToLast,
      minutesToFirst,
      nextTrainText: `首班约 ${minutesToFirst} 分钟后`,
      nextTrainClock: leg.firstTrain,
    };
  }

  if (phase === 'ended') {
    return {
      phase,
      intervalMinutes,
      periodLabel,
      minutesToLast,
      minutesToFirst,
      nextTrainText: '今日末班已过',
      nextTrainClock: null,
    };
  }

  const validAnchor =
    anchorHHMM && /^\d{1,2}:\d{2}$/.test(anchorHHMM.trim()) ? anchorHHMM.trim() : null;

  if (validAnchor) {
    const anchorMin = parseHHMMToMinutes(validAnchor);
    let nextMin = anchorMin;
    while (nextMin < nowMin) {
      nextMin += intervalMinutes;
    }
    while (nextMin - intervalMinutes >= nowMin && nextMin - intervalMinutes >= firstMin) {
      nextMin -= intervalMinutes;
    }
    if (nextMin > lastMin) {
      return {
        phase: 'ending_soon',
        intervalMinutes,
        periodLabel,
        minutesToLast,
        minutesToFirst,
        nextTrainText: `末班参考 ${leg.lastTrain}`,
        nextTrainClock: leg.lastTrain,
      };
    }
    const wait = nextMin - nowMin;
    return {
      phase,
      intervalMinutes,
      periodLabel,
      minutesToLast,
      minutesToFirst,
      nextTrainText: wait === 0 ? '即将进站' : `推算约 ${wait} 分钟后`,
      nextTrainClock: formatMinutesToHHMM(nextMin),
    };
  }

  return {
    phase,
    intervalMinutes,
    periodLabel,
    minutesToLast,
    minutesToFirst,
    nextTrainText: `约 ≤${intervalMinutes} 分钟一班`,
    nextTrainClock: null,
  };
}

export function getExternalMapLinks(fromStation: string, toStation: string) {
  const fromQuery = encodeURIComponent(`宁波地铁${fromStation}站`);
  const toQuery = encodeURIComponent(`宁波地铁${toStation}站`);
  return {
    amapUrl: `https://ditu.amap.com/dir?from%5Bname%5D=${fromQuery}&to%5Bname%5D=${toQuery}&type=bus&policy=1`,
    baiduUrl: `https://map.baidu.com/?newmap=1&s=nav%26c%3D180%26sn%3D2%24%24%24%24%24%24${fromQuery}%240%24%24%24%26en%3D2%24%24%24%24%24%24${toQuery}%240%24%24%24%26sy%3D0%26drag%3D0`,
  };
}

export const ANCHORS_STORAGE_KEY = 'ningbo-metro-perk:route-anchors:v1';

export function loadRouteAnchors(): RouteAnchorOverrides {
  try {
    const raw = window.localStorage.getItem(ANCHORS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
    );
  } catch {
    return {};
  }
}

export function saveRouteAnchors(anchors: RouteAnchorOverrides): void {
  try {
    window.localStorage.setItem(ANCHORS_STORAGE_KEY, JSON.stringify(anchors));
  } catch {
    // 忽略隐私模式写入失败
  }
}
