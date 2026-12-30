import { useEffect, useState } from 'react';
import { ArrowLeftRight, ArrowUpRight, BriefcaseBusiness, House, Pencil, TrainFront, WifiOff } from 'lucide-react';
import { planner, type CommuteRoute } from '../lib/commute';
import { getLocalDateKey } from '../lib/date';
import InlineJourney from './InlineJourney';

interface Props {
  route: CommuteRoute;
  manual: boolean;
  inline: boolean;
  onEnableInline: () => void;
  onSwap: () => void;
  onEdit: () => void;
}

function Endpoint({ home, station }: { home: boolean; station: string }) {
  const Icon = home ? House : BriefcaseBusiness;
  const parts = station.match(/^(.+?)[(（](.+)[)）]$/);
  return (
    <div className="min-w-0 text-center">
      <div className="flex items-center justify-center gap-1 text-xs text-slate-500">
        <Icon size={13} />{home ? '家' : '公司'}
      </div>
      <div className="mt-1 break-words text-base font-bold leading-snug text-slate-900">
        {parts ? <>{parts[1]}<span className="block text-xs font-normal text-slate-600">（{parts[2]}）</span></> : station}
      </div>
    </div>
  );
}

export default function CommuteCard({ route, manual, onSwap, onEdit, inline, onEnableInline }: Props) {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  const { from, to, returning, url } = route;
  const existing = Boolean(from || to);
  return (
    <section aria-label="地铁快捷查询" className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <TrainFront size={17} className="text-[#0A66C2]" />通勤路线
          {url && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-[#0A66C2]">
            {returning ? '下班' : '上班'} · {manual ? '手动' : '自动'}
          </span>}
        </h2>
        <button type="button" onClick={onEdit} className="-my-2 inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-[#0A66C2]">
          <Pencil size={13} />{url ? '编辑' : existing ? '重新选站' : '设置常用站'}
        </button>
      </div>
      {url ? (
        <div aria-live="polite" className="my-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <Endpoint home={!returning} station={from} />
          <button type="button" aria-label="切换往返方向" onClick={onSwap}
            className="grid size-11 place-items-center rounded-full border border-blue-100 bg-blue-50 text-[#0A66C2] transition active:scale-95">
            <ArrowLeftRight size={19} />
          </button>
          <Endpoint home={returning} station={to} />
        </div>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          {existing ? '请重新选择两个不同的地铁站，原有设置已保留。' : '设好家和公司附近的站点，上下班一键查车。'}
        </p>
      )}
      {!online ? (
        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <WifiOff size={14} />当前离线，联网后可查计划时刻
        </p>
      ) : url && inline ? (
        <InlineJourney key={url + getLocalDateKey()} url={url} />
      ) : url ? (
        <>
          <button type="button" onClick={onEnableInline}
            className="min-h-11 w-full rounded-xl bg-[#0A66C2] text-sm font-semibold text-white">
            在首页自动显示班次
          </button>
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>开启后会将起终点发送给地铁通</span>
            <a href={url} target="_blank" rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center text-[#0A66C2]">
              单独打开 <ArrowUpRight size={13} />
            </a>
          </div>
        </>
      ) : (
        <a href={planner} target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#0A66C2]">
          在地铁通临时查路线 <ArrowUpRight size={14} />
        </a>
      )}
    </section>
  );
}
