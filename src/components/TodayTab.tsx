import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import {
  CATEGORY_META,
  PERIOD_LABEL,
  type Perk,
  type RideLog,
  type Settings,
  type TransferTimer,
} from '../types';
import {
  computeDiscount,
  formatRuleSummary,
  formatYuan,
  getRemainingQuota,
  recommendBestPerk,
  summarizeLogs,
} from '../lib/calc';
import {
  countWorkdaysInMonth,
  diffDaysFromKey,
  formatCountdown,
  getLocalDateKey,
  getLocalMonthKey,
  getTransferRemainingMs,
  isPerkDueToday,
} from '../lib/date';
import { PRESET_DISCLAIMER } from '../data/presets';
import CommuteCard from './CommuteCard';
import CommuteRouteCard from './CommuteRouteCard';
import { getTransferDirection, type CommuteRoute } from '../lib/commute';
import { fareKey, referenceFare } from '../lib/fare';

interface TodayTabProps {
  route: CommuteRoute;
  manual: boolean;
  onSwap: () => void;
  onEnableInline: () => void;
  onEditStations: () => void;
  perks: Perk[];
  logs: RideLog[];
  settings: Settings;
  transferTimer: TransferTimer;
  onQuickLog: (perk: Perk | null) => void;
  onOpenCustomLog: (initialPerkId?: string | null) => void;
  onToggleClaim: (perkId: string) => void;
  onStartTransferTimer: () => void;
  onClearTransferTimer: () => void;
  onCopyText: (text: string, label: string) => void;
  onGoPerks: () => void;
}

export default function TodayTab({
  route,
  manual,
  onSwap,
  onEnableInline,
  onEditStations,
  perks,
  logs,
  settings,
  transferTimer,
  onQuickLog,
  onOpenCustomLog,
  onToggleClaim,
  onStartTransferTimer,
  onClearTransferTimer,
  onCopyText,
  onGoPerks,
}: TodayTabProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const nowDate = new Date();
  const todayKey = getLocalDateKey(nowDate);
  const transferDirection = getTransferDirection(route);
  const routeKey = fareKey(settings);
  const fareLabel = settings.routeFares?.[routeKey] ? '单程'
    : referenceFare(routeKey) === settings.singleFare ? '参考' : '待核对';
  const monthKey = getLocalMonthKey(nowDate);

  useEffect(() => {
    if (!transferTimer.startedAt) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [transferTimer.startedAt]);

  const monthLogs = useMemo(
    () => logs.filter((l) => l.monthKey === monthKey),
    [logs, monthKey]
  );
  const monthSummary = useMemo(() => summarizeLogs(monthLogs), [monthLogs]);

  const estimatedWorkdays = useMemo(
    () => countWorkdaysInMonth(nowDate.getFullYear(), nowDate.getMonth() + 1, settings.workdays),
    [nowDate, settings.workdays]
  );
  const estimatedFullCost = estimatedWorkdays * settings.ridesPerDay * settings.singleFare;

  const recommendation = useMemo(
    () => recommendBestPerk(perks, settings.singleFare, todayKey),
    [perks, settings.singleFare, todayKey]
  );

  const enabledPerks = useMemo(() => perks.filter((p) => p.enabled), [perks]);

  const dueUnclaimedPerks = useMemo(
    () => enabledPerks.filter((p) => isPerkDueToday(p, nowDate) && !p.claimedToday),
    [enabledPerks, nowDate]
  );

  const remainingMs = getTransferRemainingMs(transferTimer.startedAt, nowMs);
  const isTransferActive = transferTimer.startedAt !== null && remainingMs > 0;
  const isTransferUrgent = isTransferActive && remainingMs < 15 * 60 * 1000;

  return (
    <div className="space-y-4">
      {/* 月度省钱总览卡片 */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0A66C2] p-5 text-white shadow-sm">
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-10 right-10 h-24 w-24 rounded-full bg-emerald-400/20" />
        <div className="relative">
          <div className="flex items-center justify-between text-xs text-blue-100">
            <span>{nowDate.getMonth() + 1} 月通勤已省</span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 tabular-nums">
              {monthSummary.rideCount} 次乘车
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-lg font-medium text-blue-100">¥</span>
            <span className="text-4xl font-bold tracking-tight tabular-nums">
              {formatYuan(monthSummary.totalDiscount)}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/12 p-2.5 text-center backdrop-blur-sm">
            <div>
              <div className="text-[11px] text-blue-100">实付合计</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums">
                ¥{formatYuan(monthSummary.totalPaid)}
              </div>
            </div>
            <div className="border-x border-white/15">
              <div className="text-[11px] text-blue-100">综合折扣</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums">
                {monthSummary.rideCount > 0
                  ? `${(monthSummary.effectiveRate * 10).toFixed(1)} 折`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-blue-100">月通勤原价估算</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums">
                ¥{formatYuan(estimatedFullCost)}
              </div>
            </div>
          </div>
        </div>
      </section>

      <CommuteCard route={route} manual={manual} onSwap={onSwap} onEdit={onEditStations}
        inline={settings.inlineJourney === true} onEnableInline={onEnableInline} />

      {/* 今日首选刷码推荐 */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0A66C2]">
            <Sparkles className="h-4 w-4" />
            {route.url ? (
              <button type="button" onClick={onEditStations} aria-label="修改单程原价"
                className="flex min-h-8 items-center gap-1 text-left">
                进站首选 · {fareLabel} ¥{formatYuan(settings.singleFare)}
                <Pencil size={12} />
              </button>
            ) : <span>进站首选 · 单程 ¥{formatYuan(settings.singleFare)}</span>}
          </div>
          {recommendation && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                CATEGORY_META[recommendation.perk.category].badgeClass
              }`}
            >
              {CATEGORY_META[recommendation.perk.category].shortLabel}
            </span>
          )}
        </div>

        {recommendation ? (
          <div className="mt-2.5">
            <h2 className="text-base font-bold text-slate-900">{recommendation.perk.name}</h2>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
              <span className="text-xs text-slate-400 line-through tabular-nums">
                ¥{formatYuan(settings.singleFare)}
              </span>
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                ¥{formatYuan(recommendation.paidAmount)}
              </span>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                立省 ¥{formatYuan(recommendation.discountAmount)}
              </span>
              {recommendation.perk.needsClaim && !recommendation.perk.claimedToday && (
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                  记得先领券
                </span>
              )}
            </div>
            <div className="mt-2.5 flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="leading-relaxed">{recommendation.perk.entryPath}</span>
              <button
                type="button"
                onClick={() => onCopyText(recommendation.perk.entryPath, '已复制路径提示')}
                className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                title="复制路径"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onQuickLog(recommendation.perk)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0A66C2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#084f96] active:scale-[0.98]"
              >
                <TrainFront className="h-4 w-4" />
                记一次乘车
              </button>
              <button
                type="button"
                onClick={() => onOpenCustomLog(recommendation.perk.id)}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                自定义
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-600">
            <p>当前没有可用的启用渠道（或额度已用完）。</p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => onOpenCustomLog(null)}
                className="rounded-lg bg-[#0A66C2] px-3 py-1.5 text-xs font-semibold text-white"
              >
                原价记一笔
              </button>
              <button
                type="button"
                onClick={onGoPerks}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                去启用渠道
              </button>
            </div>
          </div>
        )}
      </section>

      {transferDirection && <CommuteRouteCard direction={transferDirection} />}

      {/* 90 分钟公交换乘倒计时 */}
      <section
        className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition ${
          isTransferUrgent
            ? 'border-amber-300 bg-amber-50'
            : isTransferActive
              ? 'border-emerald-200 bg-emerald-50/60'
              : 'border-slate-200/80 bg-white'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isTransferUrgent
                  ? 'bg-amber-100 text-amber-700'
                  : isTransferActive
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Clock className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                90 分钟换乘计时
              </div>
              <div className="text-xs text-slate-500">
                {isTransferActive ? (
                  <span className={isTransferUrgent ? 'font-medium text-amber-700' : 'text-emerald-700'}>
                    {isTransferUrgent ? '即将超时，请抓紧换乘' : '公交 ↔ 地铁换乘优惠窗口中'}
                  </span>
                ) : transferTimer.startedAt ? (
                  '上一轮换乘窗口已结束'
                ) : (
                  '刷卡/扫码出站或下公交时点一下开始'
                )}
              </div>
            </div>
          </div>
          {isTransferActive ? (
            <div className="flex items-center gap-2">
              <span
                className={`text-xl font-bold tabular-nums ${
                  isTransferUrgent ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {formatCountdown(remainingMs)}
              </span>
              <button
                type="button"
                onClick={onClearTransferTimer}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-800"
                title="清空计时"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onStartTransferTimer}
              className="shrink-0 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
            >
              开始计时
            </button>
          )}
        </div>
      </section>

      {/* 今日待领券提醒 */}
      {dueUnclaimedPerks.length > 0 && (
        <section className="rounded-2xl border border-amber-200/90 bg-amber-50/70 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <Bell className="h-4 w-4" />
            <span>今日待领券 / 查名额（{dueUnclaimedPerks.length}）</span>
          </div>
          <div className="mt-2.5 space-y-2">
            {dueUnclaimedPerks.map((perk) => (
              <div
                key={perk.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">{perk.name}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {perk.claimReminderTime ? `建议 ${perk.claimReminderTime}` : '今日可领'} ·{' '}
                    {formatRuleSummary(perk)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleClaim(perk.id)}
                  className="shrink-0 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                >
                  我已领
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 启用中的全部渠道速览 */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold text-slate-800">
            启用渠道额度（{enabledPerks.length}）
          </h3>
          <button
            type="button"
            onClick={onGoPerks}
            className="text-xs font-medium text-[#0A66C2] hover:underline"
          >
            管理渠道
          </button>
        </div>

        <div className="space-y-2.5">
          {enabledPerks.map((perk) => {
            const remaining = getRemainingQuota(perk);
            const disc = computeDiscount(perk, settings.singleFare, todayKey);
            const pct =
              perk.quotaLimit > 0
                ? Math.min(100, Math.round((perk.usedCount / perk.quotaLimit) * 100))
                : 0;
            const daysLeft = perk.expiresAt ? diffDaysFromKey(perk.expiresAt, todayKey) : null;
            const expired = daysLeft !== null && daysLeft < 0;
            const exhausted = remaining !== null && remaining <= 0;

            return (
              <div
                key={perk.id}
                className={`rounded-2xl border bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
                  expired || exhausted ? 'border-slate-200/60 opacity-65' : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          CATEGORY_META[perk.category].badgeClass
                        }`}
                      >
                        {CATEGORY_META[perk.category].shortLabel}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {perk.name}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-medium text-emerald-700">{formatRuleSummary(perk)}</span>
                      <span>·</span>
                      <span>{PERIOD_LABEL[perk.period]}</span>
                      {expired && <span className="font-medium text-rose-600">已过期</span>}
                      {!expired && daysLeft !== null && daysLeft <= 7 && (
                        <span className="font-medium text-amber-600">剩 {daysLeft} 天过期</span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs text-slate-400">本次可省</div>
                    <div className="text-sm font-bold text-emerald-700 tabular-nums">
                      ¥{formatYuan(disc.discountAmount)}
                    </div>
                  </div>
                </div>

                {/* 额度进度条 */}
                {perk.quotaLimit > 0 && (
                  <div className="mt-2.5">
                    <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>已用 {perk.usedCount} 次</span>
                      <span className={exhausted ? 'font-semibold text-slate-400' : 'text-slate-700'}>
                        {exhausted ? '本期已用完' : `剩余 ${remaining} / ${perk.quotaLimit} 次`}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: exhausted
                            ? '#94A3B8'
                            : CATEGORY_META[perk.category].barColor,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* 快捷动作 */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {perk.needsClaim && (
                      <button
                        type="button"
                        onClick={() => onToggleClaim(perk.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                          perk.claimedToday
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                            : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 hover:bg-amber-100'
                        }`}
                      >
                        {perk.claimedToday ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        {perk.claimedToday ? '已领券' : '标记已领'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onCopyText(perk.entryPath, '已复制路径提示')}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-100"
                    >
                      <Copy className="h-3 w-3" />
                      路径
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={expired || exhausted}
                    onClick={() => onQuickLog(perk)}
                    className="rounded-lg bg-[#0A66C2]/10 px-3 py-1.5 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#0A66C2]/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    用 1 次
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 宁波通勤小贴士与免责声明 */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 text-xs leading-relaxed text-slate-600">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800">
          <Info className="h-3.5 w-3.5 text-[#0A66C2]" />
          <span>宁波地铁省钱小贴士</span>
        </div>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-600">
          <li>误进站或临时折返：10 分钟内同站进出可自动免单。</li>
          <li>公交 ↔ 地铁换乘：90 分钟内可享 1 次换乘优惠，出站记得点上方计时器。</li>
          <li className="text-slate-500">{PRESET_DISCLAIMER}</li>
        </ul>
      </section>
    </div>
  );
}
