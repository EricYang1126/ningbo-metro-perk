import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commuteRoute } from '../commute';
import { loadJourney, parseJourneyLink, pruneJourneys, saveJourney } from '../sharedJourney';

const settings = { originStation: '逍林', destStation: '湾头', inlineJourney: true };
const out = commuteRoute(settings, false).url!;
const back = commuteRoute(settings, true).url!;
const query = '?mode=depart&datetime=202612300914&fare=cash#share=recommended.p1234-ec3-20261226';
const morning = new Date(2026, 11, 30, 9, 20);

describe('固定单条计划行程', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(morning);
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
      removeItem: (k: string) => items.delete(k),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('保留分享标识和原查询时间，刷新不替换为当前时刻', () => {
    saveJourney(out, out + query);
    vi.setSystemTime(new Date(2026, 11, 30, 11, 20));
    expect(loadJourney(out)).toEqual({ href: out + query, label: '09:14 出发查询' });
    const last = query.replace('depart', 'last').replace('0914', '');
    expect(parseJourneyLink(back + last, back)?.label).toBe('末班车');
  });

  it('不接受普通查询、错向、跨日、无效时刻或非地铁通链接', () => {
    const link = out + query;
    for (const invalid of [
      '', '无效输入', out, link.split('#')[0], back + query,
      link.replace('20261230', '20261229'), link.replace('0914', '2460'),
      link.replace('www.metroman.cn', 'example.org'), link.replace('https:', 'http:'),
      link.replace('www.', 'user@www.'), link.replace('fare=', 'other=1&fare='),
      link.replace('mode=', 'mode=last&mode='), link + '&extra=1',
    ]) expect(parseJourneyLink(invalid, out)).toBeNull();
  });

  it('往返分别固定，更换和取消仅影响当前方向', () => {
    saveJourney(out, out + query);
    expect(loadJourney(back)).toBeNull();
    saveJourney(back, back + query);
    const next = out + query.replace('p1234', 'p5678');
    saveJourney(out, next);
    pruneJourneys(settings);
    expect(loadJourney(out)?.href).toBe(next);
    saveJourney(out, null);
    expect(loadJourney(out)).toBeNull();
    expect(loadJourney(back)?.href).toBe(back + query);
  });

  it('跨日不再显示，改站或关闭页内查询会清理固定链接', () => {
    saveJourney(out, out + query);
    vi.setSystemTime(new Date(2026, 11, 31, 0, 0));
    expect(loadJourney(out)).toBeNull();
    pruneJourneys(settings);
    vi.setSystemTime(morning);
    expect(loadJourney(out)).toBeNull();
    for (const patch of [{ destStation: '鼓楼' }, { inlineJourney: false }]) {
      saveJourney(out, out + query);
      saveJourney(back, back + query);
      pruneJourneys({ ...settings, ...patch });
      expect(loadJourney(out)).toBeNull();
      expect(loadJourney(back)).toBeNull();
    }
  });
});
