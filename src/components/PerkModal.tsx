import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  CATEGORY_META,
  WEEKDAY_LABELS,
  type DiscountType,
  type Perk,
  type PerkCategory,
  type ResetPeriod,
} from '../types';
import { computeDiscount, formatYuan } from '../lib/calc';
import { getResetKey } from '../lib/date';

interface PerkModalProps {
  initialPerk: Perk | null;
  singleFare: number;
  onClose: () => void;
  onSave: (perk: Perk) => void;
}

export default function PerkModal({ initialPerk, singleFare, onClose, onSave }: PerkModalProps) {
  const isEdit = initialPerk !== null;
  const [name, setName] = useState(initialPerk?.name ?? '');
  const [category, setCategory] = useState<PerkCategory>(initialPerk?.category ?? 'unionpay');
  const [discountType, setDiscountType] = useState<DiscountType>(
    initialPerk?.discountType ?? 'fixed'
  );
  const [discountValue, setDiscountValue] = useState(
    String(initialPerk?.discountValue ?? 1.99)
  );
  const [minFare, setMinFare] = useState(String(initialPerk?.minFare ?? 2));
  const [maxDiscount, setMaxDiscount] = useState(
    initialPerk?.maxDiscount ? String(initialPerk.maxDiscount) : ''
  );
  const [period, setPeriod] = useState<ResetPeriod>(initialPerk?.period ?? 'monthly');
  const [quotaLimit, setQuotaLimit] = useState(String(initialPerk?.quotaLimit ?? 6));
  const [usedCount, setUsedCount] = useState(String(initialPerk?.usedCount ?? 0));
  const [needsClaim, setNeedsClaim] = useState(initialPerk?.needsClaim ?? true);
  const [claimReminderTime, setClaimReminderTime] = useState(
    initialPerk?.claimReminderTime ?? '08:00'
  );
  const [claimReminderDays, setClaimReminderDays] = useState<number[]>(
    initialPerk?.claimReminderDays ?? [1, 2, 3, 4, 5]
  );
  const [monthlyDay, setMonthlyDay] = useState(String(initialPerk?.monthlyDay ?? 1));
  const [expiresAt, setExpiresAt] = useState(initialPerk?.expiresAt ?? '');
  const [entryPath, setEntryPath] = useState(initialPerk?.entryPath ?? '');
  const [notes, setNotes] = useState(initialPerk?.notes ?? '');
  const [error, setError] = useState('');

  const parsedValue = Number(discountValue);
  const parsedMinFare = Number(minFare);
  const parsedMaxDiscount = maxDiscount.trim() ? Number(maxDiscount) : undefined;
  const parsedQuota = Number(quotaLimit);
  const parsedUsed = Number(usedCount);
  const parsedMonthlyDay = Math.min(28, Math.max(1, Number(monthlyDay) || 1));

  const previewPerk: Perk = {
    id: 'preview',
    name: name || '预览',
    category,
    enabled: true,
    discountType,
    discountValue: Number.isFinite(parsedValue) ? parsedValue : 0,
    minFare: Number.isFinite(parsedMinFare) ? parsedMinFare : 0,
    maxDiscount: parsedMaxDiscount && Number.isFinite(parsedMaxDiscount) ? parsedMaxDiscount : undefined,
    period,
    quotaLimit: Number.isFinite(parsedQuota) ? parsedQuota : 0,
    usedCount: 0,
    claimedToday: false,
    needsClaim,
    entryPath,
    notes,
    lastResetKey: getResetKey(period),
  };
  const preview = computeDiscount(previewPerk, singleFare);

  function toggleDay(day: number) {
    setClaimReminderDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('请填写活动名称。');
      return;
    }
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
      setError('请填写大于 0 的优惠数值。');
      return;
    }
    if (discountType === 'percent' && (parsedValue <= 0 || parsedValue >= 1)) {
      setError('折扣系数请填写 0 到 1 之间的小数（例如 95 折填 0.95）。');
      return;
    }
    if (!Number.isFinite(parsedMinFare) || parsedMinFare < 0) {
      setError('满减门槛不能为负数。');
      return;
    }
    if (!Number.isFinite(parsedQuota) || parsedQuota < 0) {
      setError('周期次数上限不能为负数（0 表示不限次数）。');
      return;
    }

    const now = new Date();
    const saved: Perk = {
      id: initialPerk?.id ?? `custom-${Date.now()}`,
      name: name.trim(),
      category,
      enabled: initialPerk?.enabled ?? true,
      discountType,
      discountValue: parsedValue,
      minFare: parsedMinFare,
      maxDiscount:
        discountType === 'percent' && parsedMaxDiscount && parsedMaxDiscount > 0
          ? parsedMaxDiscount
          : undefined,
      period,
      quotaLimit: Math.round(parsedQuota),
      usedCount: Math.max(0, Math.round(Number.isFinite(parsedUsed) ? parsedUsed : 0)),
      claimedToday: initialPerk?.claimedToday ?? false,
      needsClaim,
      claimReminderTime: claimReminderTime.trim() || undefined,
      claimReminderDays: period === 'monthly' ? undefined : claimReminderDays,
      monthlyDay: period === 'monthly' ? parsedMonthlyDay : undefined,
      entryPath: entryPath.trim() || '请在对应 App 内查看活动入口',
      notes: notes.trim(),
      expiresAt: expiresAt.trim() || undefined,
      lastResetKey:
        initialPerk && initialPerk.period === period
          ? initialPerk.lastResetKey
          : getResetKey(period, now),
      isPreset: initialPerk?.isPreset ?? false,
    };
    onSave(saved);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 sm:items-center">
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-base font-bold text-slate-900">
            {isEdit ? '编辑羊毛活动' : '新增羊毛活动'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">活动名称 *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：建行生活周五地铁 1 分钱"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">渠道分类</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PerkCategory)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
              >
                {(Object.keys(CATEGORY_META) as PerkCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_META[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">重置周期</label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as ResetPeriod)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
              >
                <option value="daily">每日重置</option>
                <option value="weekly">每周重置</option>
                <option value="monthly">每月重置</option>
                <option value="none">长期不重置</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setDiscountType('fixed');
                  if (Number(discountValue) > 0 && Number(discountValue) < 1) {
                    setDiscountValue('1.99');
                  }
                }}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  discountType === 'fixed'
                    ? 'bg-white text-[#0A66C2] shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                固定立减（元）
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscountType('percent');
                  if (Number(discountValue) >= 1) setDiscountValue('0.95');
                }}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  discountType === 'percent'
                    ? 'bg-white text-[#0A66C2] shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                折扣系数（如 0.95）
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  {discountType === 'fixed' ? '立减金额 (元)' : '折扣 (0.95 = 95折)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  满减门槛 (元)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={minFare}
                  onChange={(e) => setMinFare(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
                />
              </div>
            </div>

            {discountType === 'percent' && (
              <div className="mt-2.5">
                <label className="block text-[11px] font-medium text-slate-600">
                  单次封顶减免 (元，留空不封顶)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  placeholder="可选"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
                />
              </div>
            )}

            <div className="mt-2.5 text-[11px] text-slate-600">
              按当前单程 ¥{formatYuan(singleFare)} 试算：
              {preview.eligible ? (
                <span className="font-semibold text-emerald-700 tabular-nums">
                  实付 ¥{formatYuan(preview.paidAmount)}（省 ¥{formatYuan(preview.discountAmount)}）
                </span>
              ) : (
                <span className="font-medium text-amber-700">{preview.reason}</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                每周期上限（0=不限）
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={quotaLimit}
                onChange={(e) => setQuotaLimit(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">当前已用次数</label>
              <input
                type="number"
                min="0"
                step="1"
                value={usedCount}
                onChange={(e) => setUsedCount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
              />
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200/80 p-3">
            <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>需要提前领券 / 抢名额打卡</span>
              <input
                type="checkbox"
                checked={needsClaim}
                onChange={(e) => setNeedsClaim(e.target.checked)}
                className="h-4 w-4 accent-[#0A66C2]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500">提醒时间</label>
                <input
                  type="time"
                  value={claimReminderTime}
                  onChange={(e) => setClaimReminderTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#0A66C2]"
                />
              </div>
              {period === 'monthly' ? (
                <div>
                  <label className="block text-[11px] text-slate-500">每月几号提醒 (1-28)</label>
                  <input
                    type="number"
                    min="1"
                    max="28"
                    value={monthlyDay}
                    onChange={(e) => setMonthlyDay(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-slate-500">截止日期 (可选)</label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#0A66C2]"
                  />
                </div>
              )}
            </div>

            {period !== 'monthly' && (
              <div>
                <div className="mb-1.5 text-[11px] text-slate-500">提醒星期</div>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                    const active = claimReminderDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDay(d)}
                        className={`h-8 flex-1 rounded-lg text-xs font-medium transition ${
                          active
                            ? 'bg-[#0A66C2] text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {WEEKDAY_LABELS[d]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {period === 'monthly' && (
              <div>
                <label className="block text-[11px] text-slate-500">活动截止日期 (可选)</label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#0A66C2]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">操作路径提示</label>
            <input
              type="text"
              value={entryPath}
              onChange={(e) => setEntryPath(e.target.value)}
              placeholder="例如：云闪付 → 搜索「U惠甬城」"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">备注</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="如：名额有限、仅限某张卡、可叠加等"
              className="mt-1 w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>

          <div className="flex gap-2.5 pt-2 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#0A66C2] py-2.5 text-sm font-semibold text-white hover:bg-[#084f96]"
            >
              {isEdit ? '保存修改' : '添加活动'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
