import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Perk, Settings } from '../types';
import { computeDiscount, formatYuan } from '../lib/calc';

interface QuickLogModalProps {
  perks: Perk[];
  settings: Settings;
  initialPerkId: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    perk: Perk | null;
    fare: number;
    routeLabel: string;
    note: string;
  }) => void;
}

export default function QuickLogModal({
  perks,
  settings,
  initialPerkId,
  onClose,
  onSubmit,
}: QuickLogModalProps) {
  const [selectedPerkId, setSelectedPerkId] = useState<string>(initialPerkId ?? '');
  const [fare, setFare] = useState(String(settings.singleFare));
  const [routeLabel, setRouteLabel] = useState(() => {
    const h = new Date().getHours();
    if (settings.originStation && settings.destStation) {
      return h < 13
        ? `${settings.originStation} → ${settings.destStation}`
        : `${settings.destStation} → ${settings.originStation}`;
    }
    return h < 13 ? '早通勤' : '晚通勤';
  });
  const [note, setNote] = useState('');

  const parsedFare = Math.max(0, Number(fare) || 0);
  const selectedPerk = perks.find((p) => p.id === selectedPerkId) ?? null;
  const preview = selectedPerk
    ? computeDiscount(selectedPerk, parsedFare)
    : { eligible: true, discountAmount: 0, paidAmount: parsedFare };

  const routeOptions =
    settings.originStation && settings.destStation
      ? [
          `${settings.originStation} → ${settings.destStation}`,
          `${settings.destStation} → ${settings.originStation}`,
          '公交↔地铁换乘',
        ]
      : ['早通勤', '晚通勤', '公交↔地铁换乘'];

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (parsedFare <= 0) return;
    onSubmit({
      perk: selectedPerk,
      fare: parsedFare,
      routeLabel: routeLabel.trim() || '通勤',
      note: note.trim(),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 sm:items-center">
      <div className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-base font-bold text-slate-900">记录一次乘车</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4 pb-safe text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700">单程原价 (元)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={fare}
              onChange={(e) => setFare(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-base font-semibold tabular-nums outline-none focus:border-[#0A66C2]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">使用渠道</label>
            <select
              value={selectedPerkId}
              onChange={(e) => setSelectedPerkId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            >
              <option value="">原价乘车（无优惠）</option>
              {perks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {!p.enabled ? '（已停用）' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">行程标签</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {routeOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setRouteLabel(opt)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    routeLabel === opt
                      ? 'bg-[#0A66C2] text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">备注 (可选)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="如：换乘公交后减免"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs">
            <span className="text-emerald-800">预计实付 / 本次省下</span>
            <span className="font-bold text-emerald-700 tabular-nums">
              ¥{formatYuan(preview.paidAmount)} / 省 ¥{formatYuan(preview.discountAmount)}
            </span>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700"
            >
              取消
            </button>
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#0A66C2] py-2.5 text-sm font-semibold text-white hover:bg-[#084f96]"
            >
              保存记录
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
