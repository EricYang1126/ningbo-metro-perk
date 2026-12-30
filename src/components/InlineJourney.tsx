import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, Pin, RefreshCw } from 'lucide-react';
import { getLocalTimeHHMM } from '../lib/date';
import { journeyUrl } from '../lib/commute';
import { loadJourney, parseJourneyLink, saveJourney } from '../lib/sharedJourney';

// 只显示跨站原页，不读取、解析或保存其中的班次。
export default function InlineJourney({ url }: { url: string }) {
  const [expanded, setExpanded] = useState(true);
  const [pinned, setPinned] = useState(() => loadJourney(url));
  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState('');
  const [query, setQuery] = useState(() => Date.now());
  const [loaded, setLoaded] = useState<number>();
  const [slow, setSlow] = useState<number>();
  const loading = loaded !== query;

  function selectPlan(plan: ReturnType<typeof parseJourneyLink>) {
    saveJourney(url, plan?.href ?? null);
    setPinned(plan);
    setEditing(false);
    setLink('');
    setQuery(Date.now());
  }

  useEffect(() => {
    if (!expanded || !loading) return;
    const timer = window.setTimeout(() => setSlow(query), 12000);
    return () => window.clearTimeout(timer);
  }, [expanded, loading, query]);

  useEffect(() => {
    if (!expanded || pinned || editing) return;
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
  }, [expanded, query, pinned, editing]);

  const date = new Date(query);
  const source = pinned?.href ?? journeyUrl(url, date);
  const candidate = parseJourneyLink(link, url);
  return (
    <div className="border-t border-slate-100">
      <div className="flex items-center justify-between gap-1 text-xs">
        <button type="button" className="flex min-h-10 items-center gap-1 font-semibold text-slate-800"
          aria-expanded={expanded} onClick={() => {
            if (!expanded) setQuery(Date.now());
            setExpanded(!expanded);
          }}>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          {pinned ? '地铁通 · 已固定' : '地铁通 · 计划班次'}
        </button>
        {pinned ? (
          <button type="button" className="min-h-10 font-medium text-[#0A66C2]"
            onClick={() => { selectPlan(null); setExpanded(true); }}>
            取消固定并重查
          </button>
        ) : expanded && (
          <button type="button" onClick={() => setQuery(Date.now())}
            className="flex min-h-10 items-center gap-1 font-medium text-[#0A66C2]">
            <span className="mr-1 font-normal text-slate-500 tabular-nums">{getLocalTimeHHMM(date)} 查询</span>
            <RefreshCw size={13} className={loading && slow !== query ? 'motion-safe:animate-spin' : ''} />刷新
          </button>
        )}
      </div>
      {expanded && (
        <>
          {pinned ? (
            <p role="status" className="mb-2 rounded-lg bg-blue-50 px-2.5 py-2 text-xs text-blue-800">
              今天 {pinned.label} · 固定期间不自动更新
            </p>
          ) : (
            <div className="mb-2 rounded-xl bg-slate-50 px-3 text-xs">
              <button type="button" aria-expanded={editing}
                className="flex min-h-10 w-full items-center gap-1 font-medium text-[#0A66C2]"
                onClick={() => { setLink(''); setEditing(!editing); }}>
                <Pin size={14} />只看一条路线
                <span className="ml-auto font-normal text-slate-500">{editing ? '收起' : '用分享链接固定'}</span>
              </button>
              {editing && (
                <form className="pb-3" onSubmit={event => {
                  event.preventDefault();
                  const plan = parseJourneyLink(link, url);
                  if (plan) selectPlan(plan);
                }}>
                  <p className="mb-2 leading-relaxed text-slate-600">
                    展开下方想乘坐的路线，点「分享」，复制链接后粘贴到这里。仅固定本次查询，次日恢复自动查车。
                  </p>
                  <div className="flex items-center gap-2">
                    <input type="url" aria-label="粘贴地铁通分享链接" placeholder="粘贴分享链接"
                      value={link} onChange={e => setLink(e.target.value)} autoComplete="off"
                      spellCheck={false} maxLength={1024}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-base" />
                    <button type="submit" disabled={!candidate}
                      className="min-h-10 rounded-lg bg-[#0A66C2] px-4 font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">
                      固定
                    </button>
                  </div>
                  {link && !candidate && <p role="alert" className="mt-2 text-rose-700">
                    请复制今天同一起终点、同方向的地铁通单条路线分享链接。
                  </p>}
                </form>
              )}
            </div>
          )}
          {loading && <p role="status" className="pb-2 text-xs text-slate-600">
            {slow === query ? '加载较慢，可刷新或在地铁通打开。' : '正在查询计划行程…'}
          </p>}
          <iframe key={query} title="地铁通计划行程" src={source}
            referrerPolicy="no-referrer" sandbox="allow-scripts"
            onLoad={() => setLoaded(query)}
            className="block h-[clamp(470px,58dvh,530px)] w-full rounded-xl border border-slate-200 bg-slate-50 [zoom:0.84]" />
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>计划时间仅供参考，以站台为准</span>
            <a href={pinned?.href ?? url} target="_blank" rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-0.5 text-[#0A66C2]">
              单独打开 <ArrowUpRight size={13} />
            </a>
          </div>
        </>
      )}
    </div>
  );
}
