import type { Settings } from '../types';
import { findStation, type StationPair } from './commute';

// 地铁通 2026-12-29 两个方向的现金票价，供试算，可按车站票价修改。
export const DEFAULT_COMMUTE_FARE = 9;

export function fareKey(pair: StationPair) {
  const a = findStation(pair.originStation)?.slug;
  const b = findStation(pair.destStation)?.slug;
  return a && b && a !== b ? [a, b].sort().join(':') : '';
}

export function referenceFare(key: string) {
  return key === 'wantou:xiaolin-cixi-forest-park' ? DEFAULT_COMMUTE_FARE : undefined;
}

export function validFare(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 &&
    Number.isSafeInteger(Math.round(value * 100)) && Math.round(value * 100) / 100 === value;
}

export function fareForSelection(settings: Settings, key: string) {
  if (!key) return undefined;
  return settings.routeFares?.[key] ??
    (key === fareKey(settings) ? settings.singleFare : referenceFare(key));
}

// 旧版 4 元、7 元是全局默认值。迁移只修正有参考价且未单独定价的路线。
export function restoreFare(settings: Settings) {
  const key = fareKey(settings);
  const saved = settings.routeFares?.[key];
  const oldDefault = settings.singleFare === 4 || settings.singleFare === 7;
  const fare = saved ?? (oldDefault ? referenceFare(key) : undefined);
  return fare === undefined ? settings : { ...settings, singleFare: fare };
}

export function updateSettings(settings: Settings, patch: Partial<Settings>): Settings {
  const next = { ...settings, ...patch };
  if (patch.originStation === '' && patch.destStation === '') {
    return { ...next, routeFares: {} };
  }
  const key = fareKey(next);
  if (!key || !validFare(patch.singleFare)) return next;
  const fares = { ...settings.routeFares };
  const previous = fareKey(settings);
  if (previous && previous !== key && settings.singleFare !== referenceFare(previous)
      && settings.singleFare !== 4 && settings.singleFare !== 7) {
    fares[previous] = settings.singleFare;
  }
  fares[key] = patch.singleFare;
  return { ...next, routeFares: fares };
}
