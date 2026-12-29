import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  SlidersHorizontal,
  TrainFront,
} from 'lucide-react';
import {
  DEFAULT_COMMUTE_LEGS,
  computeLegStatus,
  getExternalMapLinks,
  loadRouteAnchors,
  saveRouteAnchors,
  type RouteAnchorOverrides,
} from '../lib/transit';

export default function CommuteRouteCard() {
  const [direction, setDirection] = useState<'outbound' | 'inbound'>(() =>
    new Date().getHours() < 13 ? 'outbound' : 'inbound'
  );
  const [now, setNow] = useState(() => new Date());
  const [anchors, setAnchors] = useState<RouteAnchorOverrides>(() => loadRouteAnchors());
  const [showCalibrate, setShowCalibrate] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    saveRouteAnchors(anchors);
  }, [anchors]);

  const legs = DEFAULT_COMMUTE_LEGS[direction];
  const statuses = useMemo(
    () => legs.map((leg) => computeLegStatus(leg, now, anchors[leg.id])),
    [legs, now, anchors]
  );

  const l10Index = legs.findIndex((l) => l.line === '10号线');
  const l10Status = l10Index >= 0 ? statuses[l10Index] : null;
  const fromStation = direction === 'outbound' ? '逍林' : '湾头';
  const toStation = direction === 'outbound' ? '湾头' : '逍林';
  const mapLinks = useMemo(() => getExternalMapLinks(fromStation, toStation), [fromStation, toStation]);

  function updateAnchor(legId: string, value: string) {
    setAnchors((prev) => {
      const next = { ...prev };
      if (!value) {
        delete next[legId];
      } else {
        next[legId] = value;
      }
      return next;
    });
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* 标题与方向切换 */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <TrainFront className="h-4 w-4 shrink-0 text-[#0284C7]" />
            <span className="truncate">
              {fromStation} → 骆兴 → {toStation}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {direction === 'outbound' ? '去程：10 号线换 7 号线' : '返程：7 号线换 10 号线'} · 按计划估算
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDirection((d) => (d === 'outbound' ? 'inbound' : 'outbound'))}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 active:scale-[0.97]"
        >
          <ArrowLeftRight className="h-3 w-3" />
          切换{direction === 'outbound' ? '返程' : '去程'}
        </button>
      </div>

      {/* 10号线末班预警 */}
      {l10Status && (l10Status.phase === 'ending_soon' || l10Status.phase === 'ended') && (
        <div
          className={`mt-2.5 flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-medium ${
            l10Status.phase === 'ended'
              ? 'bg-slate-100 text-slate-600'
              : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            {l10Status.phase === 'ended'
              ? '10 号线末班参考时间（21:20 始发）已过，请留意现场公告或改乘其他方式。'
              : `10 号线距始发末班（21:20）约剩 ${l10Status.minutesToLast} 分钟，${
                  direction === 'inbound' ? '请提前在湾头出发留足换乘时间。' : '请尽快进站。'
                }`}
          </span>
        </div>
      )}

      {/* 两段线路运行状态 */}
      <div className="mt-3 space-y-2">
        {legs.map((leg, idx) => {
          const st = statuses[idx];
          const hasAnchor = Boolean(anchors[leg.id]);
          const isEnding = st.phase === 'ending_soon';
          const isEnded = st.phase === 'ended';

          return (
            <div
              key={leg.id}
              className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: leg.lineColor }}
                    >
                      {leg.line}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {leg.from} → {leg.to}
                    </span>
                    <span className="text-[11px] text-slate-500">{leg.directionLabel}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    {leg.isTerminalRef ? '始发参考 ' : '本站参考 '}
                    {leg.firstTrain}–{leg.lastTrain} · {st.periodLabel}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {st.nextTrainClock && !isEnded && (
                    <div
                      className={`text-sm font-bold leading-tight tabular-nums ${
                        isEnding ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      {st.nextTrainClock}
                    </div>
                  )}
                  <div
                    className={`text-[11px] font-semibold tabular-nums ${
                      isEnded
                        ? 'text-slate-400'
                        : isEnding
                          ? 'text-amber-700'
                          : 'text-[#0A66C2]'
                    }`}
                  >
                    {st.nextTrainText}
                  </div>
                  {hasAnchor && !isEnded && st.phase === 'operating' && (
                    <div className="text-[10px] text-slate-400">已按实测推算</div>
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{leg.tip}</p>
            </div>
          );
        })}
      </div>

      {/* 校准实测锚点时刻（可选） */}
      <div className="mt-2.5">
        <button
          type="button"
          onClick={() => setShowCalibrate((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700"
        >
          <span className="inline-flex items-center gap-1">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            录入站台某趟实测发车时间（可精确推算下一班）
          </span>
          {showCalibrate ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showCalibrate && (
          <div className="mt-1.5 space-y-2 rounded-xl border border-slate-200/70 bg-slate-50 p-3 text-xs">
            <p className="text-[11px] leading-relaxed text-slate-500">
              只要看一次站台显示屏上的发车时间填在下面，应用就会按当前发车间隔推算本时段下一班预计几点到站（仅保存在本机）。
            </p>
            {legs.map((leg) => (
              <div key={leg.id} className="flex items-center justify-between gap-2">
                <label className="truncate text-[11px] font-medium text-slate-700">
                  {leg.line} {leg.from}站发车
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={anchors[leg.id] ?? ''}
                    onChange={(e) => updateAnchor(leg.id, e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums outline-none focus:border-[#0A66C2]"
                  />
                  {anchors[leg.id] && (
                    <button
                      type="button"
                      onClick={() => updateAnchor(leg.id, '')}
                      className="text-[11px] text-slate-400 hover:text-rose-600"
                    >
                      清空
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 外部实时路线跳转 */}
      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
        <a
          href={mapLinks.amapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
        >
          高德查实时
          <ExternalLink className="h-3 w-3 text-slate-400" />
        </a>
        <a
          href={mapLinks.baiduUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
        >
          百度查路线
          <ExternalLink className="h-3 w-3 text-slate-400" />
        </a>
      </div>
    </section>
  );
}
