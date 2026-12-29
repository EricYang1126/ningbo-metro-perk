import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  CATEGORY_META,
  PERIOD_LABEL,
  WEEKDAY_LABELS,
  type Perk,
  type PerkCategory,
} from '../types';
import { formatRuleSummary, getRemainingQuota } from '../lib/calc';
import { diffDaysFromKey, getLocalDateKey } from '../lib/date';
import { PRESET_DISCLAIMER } from '../data/presets';

interface PerksTabProps {
  perks: Perk[];
  onToggleEnabled: (perkId: string) => void;
  onAddPerk: () => void;
  onEditPerk: (perk: Perk) => void;
  onDeletePerk: (perkId: string) => void;
}

const FILTERS: Array<{ key: 'all' | PerkCategory; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'unionpay', label: '云闪付/银行' },
  { key: 'ecny', label: '数字人民币' },
  { key: 'ewallet', label: '支付宝/微信' },
  { key: 'transfer', label: '换乘/兜底' },
  { key: 'custom', label: '自定义' },
];

export default function PerksTab({
  perks,
  onToggleEnabled,
  onAddPerk,
  onEditPerk,
  onDeletePerk,
}: PerksTabProps) {
  const [filter, setFilter] = useState<'all' | PerkCategory>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const todayKey = getLocalDateKey(new Date());

  const filtered = useMemo(
    () => (filter === 'all' ? perks : perks.filter((p) => p.category === filter)),
    [perks, filter]
  );

  function formatSchedule(perk: Perk): string {
    if (!perk.claimReminderTime) return '未设领券时间';
    if (perk.period === 'monthly' && perk.monthlyDay) {
      return `每月 ${perk.monthlyDay} 日 ${perk.claimReminderTime}`;
    }
    if (perk.claimReminderDays && perk.claimReminderDays.length > 0) {
      const days = perk.claimReminderDays
        .slice()
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_LABELS[d])
        .join('、');
      return `每周${days} ${perk.claimReminderTime}`;
    }
    return `每日 ${perk.claimReminderTime}`;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">我的羊毛渠道库</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">跨日/周/月自动重置额度，历史台账保留</p>
        </div>
        <button
          type="button"
          onClick={onAddPerk}
          className="inline-flex items-center gap-1 rounded-xl bg-[#0A66C2] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#084f96] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          新增活动
        </button>
      </div>

      {/* 分类筛选 */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2 text-[11px] leading-relaxed text-[#0A66C2]">
        {PRESET_DISCLAIMER}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          该分类下还没有活动，点击右上角「新增活动」添加一个吧。
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((perk) => {
            const remaining = getRemainingQuota(perk);
            const daysLeft = perk.expiresAt ? diffDaysFromKey(perk.expiresAt, todayKey) : null;
            const expired = daysLeft !== null && daysLeft < 0;
            const isConfirming = confirmDeleteId === perk.id;

            return (
              <div
                key={perk.id}
                className={`rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition ${
                  perk.enabled ? 'border-slate-200/80' : 'border-slate-200/50 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          CATEGORY_META[perk.category].badgeClass
                        }`}
                      >
                        {CATEGORY_META[perk.category].shortLabel}
                      </span>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {PERIOD_LABEL[perk.period]}
                      </span>
                      {expired && (
                        <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                          已过期
                        </span>
                      )}
                      {!expired && daysLeft !== null && daysLeft <= 7 && (
                        <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                          剩 {daysLeft} 天
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-slate-900">{perk.name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span className="font-semibold text-emerald-700">
                        {formatRuleSummary(perk)}
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="tabular-nums">
                        {remaining === null
                          ? '不限次数'
                          : `已用 ${perk.usedCount} / ${perk.quotaLimit} 次`}
                      </span>
                    </div>
                  </div>

                  {/* 开关 */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={perk.enabled}
                    onClick={() => onToggleEnabled(perk.id)}
                    className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition ${
                      perk.enabled ? 'bg-[#0A66C2]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                        perk.enabled ? 'left-[22px]' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-2.5 space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                  <div>
                    <span className="font-medium text-slate-700">路径：</span>
                    {perk.entryPath}
                  </div>
                  <div className="flex flex-wrap gap-x-3">
                    <span>
                      <span className="font-medium text-slate-700">提醒：</span>
                      {formatSchedule(perk)}
                    </span>
                    {perk.expiresAt && (
                      <span className="tabular-nums">
                        <span className="font-medium text-slate-700">截止：</span>
                        {perk.expiresAt}
                      </span>
                    )}
                  </div>
                  {perk.notes && <div className="text-slate-500">{perk.notes}</div>}
                </div>

                <div className="mt-3 flex items-center justify-end gap-2">
                  {isConfirming ? (
                    <>
                      <span className="mr-auto text-xs text-rose-600">确定删除该活动？</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeletePerk(perk.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        确认删除
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditPerk(perk)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(perk.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
