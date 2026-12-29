import { useEffect, useRef, useState } from 'react';
import { BriefcaseBusiness, Check, House, Search, X } from 'lucide-react';
import { lineNumbers } from '../data/stations';
import { commuteRoute, findStation, searchStations, type StationPair } from '../lib/commute';
import { fareForSelection, fareKey, referenceFare, validFare } from '../lib/fare';
import type { Settings } from '../types';

type CommuteSettings = StationPair & { inlineJourney: boolean; singleFare?: number };
interface Props {
  pair: Settings;
  onSave: (pair: CommuteSettings) => void;
  onClose: () => void;
}

export default function StationDialog({ pair, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [home, setHome] = useState(() => findStation(pair.originStation));
  const [work, setWork] = useState(() => findStation(pair.destStation));
  const [editingHome, setEditingHome] = useState(!home || Boolean(work));
  const [query, setQuery] = useState('');
  const [inline, setInline] = useState((!pair.originStation && !pair.destStation) || pair.inlineJourney === true);
  const [line, setLine] = useState<number>();
  const results = searchStations(query, line);
  const duplicate = home && home === work;
  const selected = editingHome ? home : work;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const stations = { originStation: home?.name ?? '', destStation: work?.name ?? '' };
  const key = fareKey(stations);
  const initial = fareForSelection(pair, key);
  const amount = drafts[key] ?? String(initial ?? '');
  const fare = /^\d+(?:\.\d{1,2})?$/.test(amount) ? Number(amount) : NaN;
  const canSave = Boolean(key) && validFare(fare);
  const reference = referenceFare(key);
  const url = commuteRoute(stations, false).url;

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      node.close();
      document.body.style.overflow = old;
    };
  }, []);

  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [query, line, editingHome]);

  function edit(isHome: boolean) {
    setEditingHome(isHome);
    setQuery('');
    setLine(undefined);
  }

  return (
    <dialog ref={dialog} aria-labelledby="station-title" onCancel={onClose}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 h-[min(86dvh,660px)] max-h-[96dvh] w-full max-w-md rounded-t-3xl bg-white text-slate-900 shadow-xl backdrop:bg-slate-900/45 sm:my-auto sm:rounded-3xl">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between px-5 pt-3">
          <h2 id="station-title" className="font-bold">设置常用站</h2>
          <button type="button" aria-label="取消设置" onClick={onClose} className="-mr-2 grid size-10 place-items-center text-slate-500">
            <X size={19} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 px-4 py-2">
          {[true, false].map(isHome => {
            const Icon = isHome ? House : BriefcaseBusiness;
            const station = isHome ? home : work;
            return (
              <button key={String(isHome)} type="button" onClick={() => edit(isHome)} aria-pressed={isHome === editingHome}
                className="min-w-0 rounded-xl border border-slate-200 p-2.5 text-left aria-pressed:border-[#0A66C2] aria-pressed:bg-blue-50 aria-pressed:text-[#0A66C2]">
                <span className="flex items-center gap-1 text-xs"><Icon size={14} />{isHome ? '家附近' : '公司附近'}</span>
                <span className="mt-1 block truncate text-sm font-semibold">{station?.name ?? '请选择车站'}</span>
              </button>
            );
          })}
        </div>
        <div className="mx-4 flex shrink-0 items-center gap-2 rounded-xl bg-slate-100 px-3 focus-within:ring-2 focus-within:ring-blue-500">
          <Search size={16} className="text-slate-500" />
          <input type="search" aria-label="搜索车站" placeholder="搜索车站，如鼓楼" autoComplete="off"
            value={query} onChange={e => { setQuery(e.target.value); setLine(undefined); }}
            className="min-w-0 flex-1 py-2 text-base outline-none" />
        </div>
        <div className="grid shrink-0 grid-cols-6 gap-1 px-4 py-2">
          {[undefined, ...lineNumbers].map(n => (
            <button key={n ?? 'all'} type="button" aria-pressed={line === n}
              onClick={() => { setLine(n); setQuery(''); }}
              className="rounded-lg bg-slate-100 py-2 text-xs font-medium text-slate-600 first:col-span-2 aria-pressed:bg-[#0A66C2] aria-pressed:text-white">
              {n ? n + '号线' : '全部'}
            </button>
          ))}
        </div>
        <div ref={list} className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain border-t border-slate-100 px-5">
          {results.map(s => (
            <button key={s.slug} type="button" aria-pressed={s === selected}
              className="flex min-h-12 w-full items-center gap-2 text-left text-sm font-medium aria-pressed:text-[#0A66C2]"
              onClick={() => {
                if (editingHome) setHome(s);
                else setWork(s);
                if (editingHome && !work) edit(false);
                else if (!editingHome && !home) edit(true);
              }}>
              {s.name}
              {s === selected && <Check size={16} />}
              <span className="ml-auto shrink-0 text-xs font-normal text-slate-500">{s.lines.join(' / ')} 号线</span>
            </button>
          ))}
          {!results.length && <p className="py-5 text-center text-sm text-slate-500">没找到车站，试试部分站名或按线路选择</p>}
        </div>
        <div className="pb-safe shrink-0 border-t border-slate-100 px-4 pt-2">
          {url && (
            <div className="mb-2 flex items-center gap-2 text-xs">
              <label htmlFor="route-fare" className="shrink-0 font-semibold">单程原价</label>
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 focus-within:border-blue-500">
                ¥
                <input id="route-fare" type="text" inputMode="decimal" placeholder="请填写"
                  className="w-16 py-1.5 text-base tabular-nums outline-none"
                  value={amount} onFocus={e => e.target.select()}
                  onChange={e => setDrafts({ ...drafts, [key]: e.target.value })}
                  aria-invalid={!!amount && !canSave} />
              </div>
              {amount && !canSave ? (
                <span className="text-rose-600">请输入正数，最多两位小数</span>
              ) : reference ? (
                <span className="text-slate-500">参考 ¥{reference}，可修改</span>
              ) : (
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-[#0A66C2]">查票价 ↗</a>
              )}
            </div>
          )}
          <label className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={inline} onChange={e => setInline(e.target.checked)}
              className="size-4 shrink-0 accent-[#0A66C2]" />
            首页自动查班次（将起终点发送给地铁通）
          </label>
          <p role="status" className={duplicate ? 'text-xs text-rose-600' : 'text-xs text-slate-500'}>
            {duplicate ? '家和公司请选择不同的站点' : url
              ? '往返共用原价，优惠试算和记账同步更新。'
              : '13:00 切换为下班方向，记账同步换向。'}
          </p>
          <div className="my-2 flex gap-3">
            {(pair.originStation || pair.destStation) && (
              <button type="button" className="px-2 text-sm text-slate-600" onClick={() => onSave({ originStation: '', destStation: '', inlineJourney: false })}>
                清除站点和票价
              </button>
            )}
            <button type="button" disabled={!canSave}
              onClick={() => canSave && onSave({ ...stations, singleFare: fare, inlineJourney: inline })}
              className="min-h-11 flex-1 rounded-xl bg-[#0A66C2] text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">
              保存路线
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
