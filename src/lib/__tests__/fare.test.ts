import { describe, expect, it } from 'vitest';
import { createDefaultSettings, createDefaultState } from '../../data/presets';
import { computeDiscount, recommendBestPerk } from '../calc';
import { fareForSelection, fareKey, updateSettings, validFare } from '../fare';
import { exportBackupJson, importBackupJson } from '../storage';

const commute = { originStation: '湾头站', destStation: '逍林（慈溪森林公园）' };
const other = { originStation: '鼓楼', destStation: '霞浦' };

describe('路线与票价联动', () => {
  it.each([4, 7])('旧版 %i 元默认价随已选路线更新，保留账单原价', singleFare => {
    const state = createDefaultState();
    state.settings = { ...state.settings, ...commute, singleFare };
    state.logs.push({
      id: 'old', timestamp: '2026-12-29T08:00:00+08:00', dateKey: '2026-12-29',
      monthKey: '2026-12', perkId: null, category: 'none', perkName: '原价乘车', originalFare: singleFare,
      discountAmount: 0, paidAmount: singleFare, routeLabel: '湾头 → 逍林',
    });
    const restored = importBackupJson(exportBackupJson(state));
    expect(restored.settings.singleFare).toBe(9);
    expect(restored.logs).toEqual(state.logs);
    expect(recommendBestPerk(restored.perks, restored.settings.singleFare, '2026-12-29'))
      .toMatchObject({ paidAmount: 7.01, discountAmount: 1.99 });
    const card = restored.perks.find(p => p.discountValue === 0.95)!;
    expect(computeDiscount(card, restored.settings.singleFare)).toMatchObject({
      paidAmount: 8.55, discountAmount: 0.45,
    });
  });

  it('新路线不继承其他票价，返回已定价路线时按站名、别名、方向匹配', () => {
    const defaults = createDefaultSettings();
    expect(defaults.singleFare).toBe(9);
    expect(fareKey(defaults)).toBe(fareKey(commute));
    expect(fareForSelection(defaults, fareKey(other))).toBeUndefined();
    const changed = updateSettings(defaults, { ...other, singleFare: 5 });
    expect(fareForSelection(changed, fareKey(commute))).toBe(9);
    const back = updateSettings(changed, { ...commute, singleFare: 9 });
    expect(fareForSelection(back, fareKey({ originStation: '霞浦', destStation: '鼓楼站' }))).toBe(5);
    const cleared = updateSettings(back, { originStation: '', destStation: '' });
    expect(fareForSelection(cleared, fareKey(other))).toBeUndefined();
  });

  it('新版本手动改为 4 或 7 元，切换、换向、导入后也保留', () => {
    for (const singleFare of [4, 7]) {
      const state = createDefaultState();
      state.settings = updateSettings(state.settings, { singleFare });
      const restored = importBackupJson(exportBackupJson(state)).settings;
      expect(restored.singleFare).toBe(singleFare);
      const changed = updateSettings(restored, { ...other, singleFare: 3.5 });
      expect(fareForSelection(changed, fareKey(commute))).toBe(singleFare);
    }
  });

  it('不覆盖旧版自定义价格和无参考价的路线', () => {
    const state = createDefaultState();
    state.settings.singleFare = 8;
    expect(importBackupJson(exportBackupJson(state)).settings.singleFare).toBe(8);
    state.settings = { ...state.settings, ...other, singleFare: 4 };
    expect(importBackupJson(exportBackupJson(state)).settings.singleFare).toBe(4);
  });

  it('忽略损坏的分路线票价', () => {
    for (const amount of [NaN, Infinity, 0, -1, 3.141, '4', null]) expect(validFare(amount)).toBe(false);
    const state = createDefaultState();
    state.settings.routeFares = { [fareKey(commute)]: -1, invalid: 3 };
    expect(importBackupJson(exportBackupJson(state)).settings.routeFares).toEqual({});
  });
});
