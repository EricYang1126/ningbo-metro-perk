import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMMUTE_LEGS,
  computeLegStatus,
  getExternalMapLinks,
} from '../transit';

describe('transit schedule utils', () => {
  const xiaolinLeg = DEFAULT_COMMUTE_LEGS.outbound[0]; // 10号线 逍林→骆兴 06:30–21:20
  const wantouLeg = DEFAULT_COMMUTE_LEGS.inbound[0]; // 7号线 湾头→骆兴 06:02–22:37

  it('detects before_first, operating, ending_soon, and ended phases', () => {
    expect(computeLegStatus(xiaolinLeg, new Date(2026, 11, 29, 6, 0)).phase).toBe(
      'before_first'
    );
    expect(computeLegStatus(xiaolinLeg, new Date(2026, 11, 29, 8, 10)).phase).toBe('operating');
    expect(computeLegStatus(xiaolinLeg, new Date(2026, 11, 29, 20, 50)).phase).toBe(
      'ending_soon'
    );
    expect(computeLegStatus(xiaolinLeg, new Date(2026, 11, 29, 21, 35)).phase).toBe('ended');
  });

  it('uses weekday peak / off-peak / weekend / late intervals correctly', () => {
    // 2026-12-29 is Tuesday
    expect(computeLegStatus(wantouLeg, new Date(2026, 11, 29, 8, 0)).intervalMinutes).toBe(6);
    expect(computeLegStatus(wantouLeg, new Date(2026, 11, 29, 14, 0)).intervalMinutes).toBe(8);
    expect(computeLegStatus(wantouLeg, new Date(2026, 11, 29, 20, 30)).intervalMinutes).toBe(10);
    // 2026-12-27 is Sunday
    expect(computeLegStatus(xiaolinLeg, new Date(2026, 11, 27, 10, 0)).intervalMinutes).toBe(10);
  });

  it('projects next train clock accurately when user provides an anchor time', () => {
    const status = computeLegStatus(xiaolinLeg, new Date(2026, 11, 29, 8, 10), '07:50');
    expect(status.nextTrainClock).toBe('08:14');
    expect(status.nextTrainText).toBe('推算约 4 分钟后');
  });

  it('generates encoded external map links', () => {
    const links = getExternalMapLinks('逍林', '湾头');
    expect(links.amapUrl).toContain('ditu.amap.com');
    expect(links.amapUrl).toContain(encodeURIComponent('宁波地铁逍林站'));
    expect(links.baiduUrl).toContain('map.baidu.com');
    expect(links.baiduUrl).toContain(encodeURIComponent('宁波地铁湾头站'));
  });
});
