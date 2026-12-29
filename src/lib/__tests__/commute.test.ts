import { describe, expect, it } from 'vitest';
import { lineNumbers, stations } from '../../data/stations';
import { createDefaultState } from '../../data/presets';
import { commutePeriod, commuteRoute, findStation, getTransferDirection, journeyUrl, planner, searchStations } from '../commute';
import { exportBackupJson, importBackupJson } from '../storage';

const pair = { originStation: '鼓楼', destStation: '霞浦' };

describe('宁波地铁快捷查询', () => {
  it('经骆兴换乘的估算跟随起终点换向，其他站点不显示专用卡片', () => {
    const defaults = createDefaultState().settings;
    expect(getTransferDirection(commuteRoute(defaults, false))).toBe('outbound');
    expect(getTransferDirection(commuteRoute(defaults, true))).toBe('inbound');
    const reversed = { originStation: '湾头站', destStation: '逍林（慈溪森林公园）' };
    expect(getTransferDirection(commuteRoute(reversed, false))).toBe('inbound');
    expect(getTransferDirection(commuteRoute(pair, true))).toBeNull();
  });

  it('站名和链接标识唯一，换乘站可按各条线路找到', () => {
    expect(new Set(stations.map(s => s.slug)).size).toBe(187);
    expect(stations).toHaveLength(187);
    for (const station of stations) {
      expect(station.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(findStation(station.name)).toBe(station);
    }
    expect(lineNumbers).toEqual([1,2,3,4,5,6,7,8,10,12]);
    expect(searchStations('鼓', 1)).toEqual(searchStations('鼓楼', 2));
    expect(searchStations('鼓楼', 3)).toHaveLength(0);
    expect(searchStations('宁波火车站')[0].lines).toEqual([2, 4]);
  });

  it('兼容旧版手填的括号、空格、别名和站字后缀', () => {
    expect(findStation(' 鼓楼地铁站 ')).toBe(findStation('鼓楼'));
    expect(findStation('宁波火车站')?.slug).toBe('ningbo-railway-station');
    expect(findStation('东门口（天一广场）站')).toBe(findStation('天一广场'));
    expect(findStation('东门口')?.slug).toBe('dongmenkou-tianyi-square');
  });

  it('往返链接不固定日期，地址只包含站点', () => {
    expect(commuteRoute(pair, false)).toMatchObject({ label:'鼓楼 → 霞浦', url: planner + '/gulou-to-xiapu' });
    expect(commuteRoute(pair, true)).toMatchObject({ label:'霞浦 → 鼓楼', url: planner + '/xiapu-to-gulou' });
    expect(commuteRoute({ ...pair, destStation:'红联' }, false).url).toBe(planner + '/gulou-to-honglian');
  });

  it('未设置、同站或陌生输入不生成外部路线链接', () => {
    for (const destStation of ['', '鼓楼站', '某公司', '../bad?query=foo', 'constructor']) {
      expect(commuteRoute({ ...pair, destStation }, false).url).toBeNull();
    }
    expect(commuteRoute({ originStation: '', destStation: '' }, true).label).toBe('晚通勤');
  });

  it('湾头与逍林的页内查询按设备时间生成，换向和跨年后不复用上次时刻', () => {
    const commute = { originStation: '逍林（慈溪森林公园）', destStation: '湾头' };
    const back = commuteRoute(commute, true);
    const out = commuteRoute(commute, false);
    expect(journeyUrl(back.url!, new Date(2026,11,31,23,59))).toBe(
      planner + '/wantou-to-xiaolin-cixi-forest-park?mode=depart&fare=cash&datetime=202612312359'
    );
    expect(journeyUrl(out.url!, new Date(2027,0,1,0,2))).toBe(
      planner + '/xiaolin-cixi-forest-park-to-wantou?mode=depart&fare=cash&datetime=202701010002'
    );
  });

  it('旧备份或其他设备还原的站点需在本机开启自动查询', () => {
    const state = createDefaultState();
    Object.assign(state.settings, pair);
    for (const enabled of [undefined, true]) {
      state.settings.inlineJourney = enabled;
      expect(importBackupJson(exportBackupJson(state)).settings).toMatchObject({
        ...pair, inlineJourney: false,
      });
    }
  });

  it('本地时间 13 点和跨年零点重置手动方向', () => {
    const morning = commutePeriod(new Date(2026,11,31,12,59));
    const evening = commutePeriod(new Date(2026,11,31,13));
    const next = commutePeriod(new Date(2027,0,1,0));
    expect(morning.returning).toBe(false);
    expect(evening.returning).toBe(true);
    expect(next.returning).toBe(false);
    expect(new Set([morning.key, evening.key, next.key]).size).toBe(3);
  });

  it('v1 备份还原后保持站名和旧版自定义路线', () => {
    const state = createDefaultState();
    state.settings.originStation = '鼓楼站';
    state.settings.destStation = '我的公司';
    const restored = importBackupJson(exportBackupJson(state));
    expect(restored.settings).toEqual(state.settings);
    expect(commuteRoute(restored.settings, false).label).toBe('鼓楼站 → 我的公司');
  });
});
