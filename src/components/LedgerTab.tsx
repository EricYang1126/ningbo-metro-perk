import { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { CATEGORY_META, type PerkCategory, type RideLog } from '../types';
import { formatYuan, summarizeLogs } from '../lib/calc';
import { formatLogTime, getLocalMonthKey } from '../lib/date';
import { exportLedgerCsv } from '../lib/storage';
import { downloadTextFile } from '../lib/ics';

interface LedgerTabProps {
  logs: RideLog[];
  onOpenCustomLog: () => void;
  onDeleteLog: (logId: string) => void;
}

export default function LedgerTab({ logs, onOpenCustomLog, onDeleteLog }: LedgerTabProps) {
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const currentMonthKey = getLocalMonthKey(new Date());

  const scopedLogs = useMemo(() => {
    const filtered =
      scope === 'month' ? logs.filter((l) => l.monthKey === currentMonthKey) : logs;
    return filtered.slice().sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [logs, scope, currentMonthKey]);

  const summary = useMemo(() => summarizeLogs(scopedLogs), [scopedLogs]);

  function handleExportCsv() {
    const csv = exportLedgerCsv(scopedLogs);
    const filename =
      scope === 'month'
        ? `ningbo-metro-ledger-${currentMonthKey}.csv`
        : 'ningbo-metro-ledger-all.csv';
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8');
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setScope('month')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              scope === 'month' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            本月
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              scope === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            全部
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={scopedLogs.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={onOpenCustomLog}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0A66C2] px-3 py-2 text-xs font-semibold text-white hover:bg-[#084f96]"
          >
            <Plus className="h-3.5 w-3.5" />
            补记
          </button>
        </div>
      </div>

      {/* 汇总卡片 */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-3.5">
          <div className="text-xs text-emerald-800">{scope === 'month' ? '本月已省' : '累计已省'}</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
            ¥{formatYuan(summary.totalDiscount)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700/80 tabular-nums">
            共 {summary.rideCount} 次乘车
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5">
          <div className="text-xs text-slate-500">实付 / 原价</div>
          <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
            ¥{formatYuan(summary.totalPaid)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            原价 ¥{formatYuan(summary.totalOriginal)} ·{' '}
            {summary.rideCount > 0 ? `${(summary.effectiveRate * 10).toFixed(1)}折` : '—'}
          </div>
        </div>
      </section>

      {/* 按渠道省钱占比 */}
      {summary.byCategory.length > 0 && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h3 className="text-xs font-semibold text-slate-800">各渠道省钱贡献</h3>
          <div className="mt-3 space-y-2.5">
            {summary.byCategory.map((item) => {
              const isNone = item.category === 'none';
              const meta = isNone ? null : CATEGORY_META[item.category as PerkCategory];
              return (
                <div key={item.category}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      {meta ? meta.label : '原价乘车'}（{item.count} 次）
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      省 ¥{formatYuan(item.saved)}{' '}
                      <span className="font-normal text-slate-400">({item.share}%)</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(item.share, item.saved > 0 ? 4 : 0)}%`,
                        backgroundColor: meta ? meta.barColor : '#94A3B8',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 明细记录 */}
      <section className="space-y-2">
        <h3 className="px-1 text-xs font-semibold text-slate-700">
          乘车明细（{scopedLogs.length}）
        </h3>
        {scopedLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            还没有乘车省钱记录。去「今日」点一下「记一次乘车」吧。
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
            {scopedLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {log.perkName}
                    </span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      {log.routeLabel}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {formatLogTime(log.timestamp)} · 原价 ¥{formatYuan(log.originalFare)} → 实付 ¥
                    {formatYuan(log.paidAmount)}
                    {log.note ? ` · ${log.note}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      log.discountAmount > 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {log.discountAmount > 0 ? `-¥${formatYuan(log.discountAmount)}` : '原价'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteLog(log.id)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="删除记录并回滚当期额度"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
