import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { getLocalTimeHHMM } from '../lib/date';
import { journeyUrl } from '../lib/commute';

// 只显示跨站原页，不读取、解析或保存其中的班次。
export default function InlineJourney({ url }: { url: string }) {
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState(() => Date.now());
  const [loaded, setLoaded] = useState<number>();
  const [slow, setSlow] = useState<number>();
  const loading = loaded !== query;

  useEffect(() => {
    if (!expanded || !loading) return;
    const timer = window.setTimeout(() => setSlow(query), 12000);
    return () => window.clearTimeout(timer);
  }, [expanded, loading, query]);

  useEffect(() => {
    if (!expanded) return;
    const resume = () => {
      const now = Date.now();
      if (!document.hidden && now - query >= 60000) setQuery(now);
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
    };
  }, [expanded, query]);

  const date = new Date(query);
  return (
    <div className="border-t border-slate-100">
      <div className="flex items-center justify-between gap-1 text-xs">
        <button type="button" className="flex min-h-10 items-center gap-1 font-semibold text-slate-800"
          aria-expanded={expanded} onClick={() => {
            if (!expanded) setQuery(Date.now());
            setExpanded(!expanded);
          }}>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          地铁通 · 计划班次
        </button>
        {expanded && (
          <button type="button" onClick={() => setQuery(Date.now())}
            className="flex min-h-10 items-center gap-1 font-medium text-[#0A66C2]">
            <span className="mr-1 font-normal text-slate-500 tabular-nums">{getLocalTimeHHMM(date)} 查询</span>
            <RefreshCw size={13} className={loading && slow !== query ? 'motion-safe:animate-spin' : ''} />刷新
          </button>
        )}
      </div>
      {expanded && (
        <>
          {loading && <p role="status" className="pb-2 text-xs text-slate-600">
            {slow === query ? '加载较慢，可刷新或在地铁通打开。' : '正在查询计划行程…'}
          </p>}
          <iframe key={query} title="地铁通计划行程" src={journeyUrl(url, date)}
            referrerPolicy="no-referrer" sandbox="allow-scripts"
            onLoad={() => setLoaded(query)}
            className="block h-[clamp(470px,58dvh,530px)] w-full rounded-xl border border-slate-200 bg-slate-50 [zoom:0.84]" />
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>计划时间仅供参考，以站台为准</span>
            <a href={url} target="_blank" rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-0.5 text-[#0A66C2]">
              单独打开 <ArrowUpRight size={13} />
            </a>
          </div>
        </>
      )}
    </div>
  );
}
