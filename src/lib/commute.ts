import { stations, type Station } from '../data/stations';
import type { Settings } from '../types';
import { getLocalDateKey, getLocalTimeHHMM } from './date';

export const planner = 'https://www.metroman.cn/planner/ningbo';
export function journeyUrl(routeUrl: string, now: Date) {
  const digits = getLocalDateKey(now).replaceAll('-', '') + getLocalTimeHHMM(now).replace(':', '');
  return `${routeUrl}?mode=depart&fare=cash&datetime=${digits}`;
}

export type StationPair = Pick<Settings, 'originStation' | 'destStation'>;

function normalize(input: string) {
  return input.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

// 兼容旧版自由输入的“鼓楼站”“宁波火车站”和带括号的站名。
function names(station: Station) {
  const [main, alias] = station.name.split(/[()]/);
  return alias ? [station.name, main, alias] : [main];
}

const index = new Map(stations.flatMap(s => names(s).map(name => [normalize(name), s] as const)));

export function findStation(input: string) {
  const key = normalize(input);
  return index.get(key) ?? index.get(key.replace(/地铁站$|站$/, ''));
}

export function searchStations(input: string, line?: number) {
  const key = normalize(input);
  const exact = findStation(key);
  return stations.filter(s => (!line || s.lines.includes(line)) && (
    s === exact || normalize(s.name).includes(key) || s.slug.includes(key)
  ));
}

export function commutePeriod(now: Date) {
  const returning = now.getHours() >= 13;
  return { returning, key: getLocalDateKey(now) + (returning ? '-pm' : '-am') };
}

export function commuteRoute(pair: StationPair, returning: boolean) {
  const home = pair.originStation.trim();
  const work = pair.destStation.trim();
  const [from, to] = returning ? [work, home] : [home, work];
  const start = findStation(from);
  const end = findStation(to);
  const url = start && end && start !== end
    ? `${planner}/${start.slug}-to-${end.slug}`
    : null;
  return {
    from, to, returning, url,
    label: from && to ? `${from} → ${to}` : returning ? '晚通勤' : '早通勤',
  };
}

export type CommuteRoute = ReturnType<typeof commuteRoute>;

// 仅这对站点有经骆兴换乘的本地分段时刻，方向跟随实际起终点。
export function getTransferDirection(route: CommuteRoute) {
  const from = findStation(route.from)?.slug;
  const to = findStation(route.to)?.slug;
  if (from === 'xiaolin-cixi-forest-park' && to === 'wantou') return 'outbound';
  if (from === 'wantou' && to === 'xiaolin-cixi-forest-park') return 'inbound';
  return null;
}
