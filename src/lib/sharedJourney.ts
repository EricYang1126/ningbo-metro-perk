import type { Settings } from '../types';
import { commuteRoute } from './commute';
import { getLocalDateKey } from './date';

const storageKey = 'ningbo-metro-perk:pinned-journeys';

// 地铁通的分享标识与查询时间绑定。只接收当前方向、当天的原始分享链接。
export function parseJourneyLink(text: string, routeUrl: string, now = new Date()) {
  if (!text || text.length > 1024) return null;
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.origin !== 'https://www.metroman.cn' || url.origin + url.pathname !== routeUrl ||
      url.username || url.password ||
      !/^#share=[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(url.hash)) return null;
  const params = url.searchParams;
  const mode = params.get('mode');
  const date = params.get('datetime') ?? '';
  if (params.size !== 3 || params.get('fare') !== 'cash' ||
      !date.startsWith(getLocalDateKey(now).replaceAll('-', ''))) return null;

  let label: string;
  if (mode === 'first' || mode === 'last') {
    if (date.length !== 8) return null;
    label = mode === 'first' ? '首班车' : '末班车';
  } else {
    if ((mode !== 'depart' && mode !== 'arrive') || !/^\d{8}([01]\d|2[0-3])[0-5]\d$/.test(date)) return null;
    label = date.slice(8, 10) + ':' + date.slice(10) + (mode === 'depart' ? ' 出发查询' : ' 到达查询');
  }
  return { href: url.href, label };
}

// 单独保存临时链接，不随账本导出，不读写地铁通网页中的内容。
function readLinks(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string').slice(0, 2) : [];
  } catch {
    return [];
  }
}

function writeLinks(links: string[]) {
  try {
    if (links.length) localStorage.setItem(storageKey, JSON.stringify(links));
    else localStorage.removeItem(storageKey);
  } catch {
    // 存储不可用时，仍可在当前卡片上查看。
  }
}

export function loadJourney(routeUrl: string) {
  for (const link of readLinks()) {
    const plan = parseJourneyLink(link, routeUrl);
    if (plan) return plan;
  }
  return null;
}

export function saveJourney(routeUrl: string, href: string | null) {
  const rest = readLinks().filter(link => !parseJourneyLink(link, routeUrl));
  const plan = href && parseJourneyLink(href, routeUrl);
  writeLinks(plan ? [plan.href, ...rest].slice(0, 2) : rest);
}

export function pruneJourneys(settings: Pick<Settings, 'originStation' | 'destStation' | 'inlineJourney'>) {
  const links = readLinks();
  if (!links.length) return;
  const routes = settings.inlineJourney ? [false, true].map(d => commuteRoute(settings, d).url) : [];
  writeLinks(links.filter(link => routes.some(url => url && parseJourneyLink(link, url))));
}
