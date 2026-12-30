import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Home, Receipt, Tags, TrainFront, X } from 'lucide-react';
import type { AppState, Perk, RideLog, Settings, TabKey } from './types';
import { WEEKDAY_LABELS } from './types';
import { createDefaultState } from './data/presets';
import { computeDiscount, formatYuan } from './lib/calc';
import {
  getIsoWeekday,
  getLocalDateKey,
  getLocalMonthKey,
  getLocalTimeHHMM,
  getResetKey,
  isPerkDueToday,
} from './lib/date';
import { applyPeriodResets, importBackupJson, loadState, saveState } from './lib/storage';
import { commutePeriod, commuteRoute } from './lib/commute';
import { updateSettings } from './lib/fare';
import { pruneJourneys } from './lib/sharedJourney';
import StationDialog from './components/StationDialog';
import TodayTab from './components/TodayTab';
import PerksTab from './components/PerksTab';
import PerkModal from './components/PerkModal';
import LedgerTab from './components/LedgerTab';
import RemindersTab from './components/RemindersTab';
import QuickLogModal from './components/QuickLogModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ToastState {
  message: string;
  undo?: () => void;
}

const TABS: Array<{ key: TabKey; label: string; icon: typeof Home }> = [
  { key: 'today', label: '今日', icon: Home },
  { key: 'perks', label: '渠道', icon: Tags },
  { key: 'ledger', label: '台账', icon: Receipt },
  { key: 'reminders', label: '提醒', icon: Bell },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState(new Date()));
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [editingPerk, setEditingPerk] = useState<Perk | null | undefined>(undefined);
  const [quickLogPerkId, setQuickLogPerkId] = useState<string | null | undefined>(undefined);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [editingStations, setEditingStations] = useState(false);
  const [period, setPeriod] = useState(() => commutePeriod(new Date()));
  const [swappedPeriod, setSwappedPeriod] = useState<string | null>(null);
  const manual = swappedPeriod === period.key;
  const route = commuteRoute(state.settings, period.returning !== manual);
  const { originStation, destStation, inlineJourney } = state.settings;
  useEffect(() => {
    pruneJourneys({ originStation, destStation, inlineJourney });
  }, [originStation, destStation, inlineJourney, period.key]);

  // 切换时段后恢复自动方向；从地铁通或后台返回时立即校准。
  useEffect(() => {
    let timer: number;
    const sync = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const next = commutePeriod(now);
      setPeriod(prev => prev.key === next.key ? prev : next);
      const boundary = new Date(now);
      boundary.setHours(next.returning ? 24 : 13, 0, 0, 0);
      timer = window.setTimeout(sync, boundary.getTime() - now.getTime());
    };
    sync();
    window.addEventListener('pageshow', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  // 持久化到 localStorage
  useEffect(() => {
    saveState(state);
  }, [state]);

  // 监听 PWA 安装事件
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const showToast = useCallback((message: string, undo?: () => void) => {
    setToast({ message, undo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), undo ? 4500 : 2500);
  }, []);

  // 每 30 秒检查周期重置与前台提醒
  useEffect(() => {
    const check = () => {
      const now = new Date();
      const todayKey = getLocalDateKey(now);
      const hhmm = getLocalTimeHHMM(now);
      const weekday = getIsoWeekday(now);

      setState((prev) => {
        const resetPerks = applyPeriodResets(prev.perks, now);
        const perksChanged = resetPerks !== prev.perks;

        if (!prev.settings.notificationsEnabled) {
          return perksChanged ? { ...prev, perks: resetPerks } : prev;
        }

        const nextNotified = { ...prev.settings.lastNotifiedMap };
        const firedMessages: string[] = [];

        const isWorkday = prev.settings.workdays.includes(weekday);
        if (isWorkday && hhmm === prev.settings.morningCommuteTime) {
          const key = 'commute-morning';
          if (nextNotified[key] !== todayKey) {
            nextNotified[key] = todayKey;
            firedMessages.push('早通勤时间到，进站前记得先看今日首选立减渠道');
          }
        }
        if (isWorkday && hhmm === prev.settings.eveningCommuteTime) {
          const key = 'commute-evening';
          if (nextNotified[key] !== todayKey) {
            nextNotified[key] = todayKey;
            firedMessages.push('晚通勤时间到，别忘了用立减或开启 90 分钟换乘计时');
          }
        }

        for (const perk of resetPerks) {
          if (!perk.claimReminderTime || perk.claimedToday) continue;
          if (!isPerkDueToday(perk, now)) continue;
          if (hhmm === perk.claimReminderTime) {
            const key = `perk-${perk.id}`;
            if (nextNotified[key] !== todayKey) {
              nextNotified[key] = todayKey;
              firedMessages.push(`领券提醒：${perk.name}`);
            }
          }
        }

        if (firedMessages.length > 0) {
          const combined = firedMessages.join('；');
          setBanner(combined);
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('甬铁省省提醒', {
              body: combined,
              icon: './icons/icon-192.png',
            });
          }
          return {
            ...prev,
            perks: resetPerks,
            settings: { ...prev.settings, lastNotifiedMap: nextNotified },
          };
        }

        return perksChanged ? { ...prev, perks: resetPerks } : prev;
      });
    };

    check();
    const id = window.setInterval(check, 30000);
    return () => window.clearInterval(id);
  }, []);

  const recordRide = useCallback(
    (payload: { perk: Perk | null; fare: number; routeLabel: string; note?: string }) => {
      const now = new Date();
      const dateKey = getLocalDateKey(now);
      const monthKey = getLocalMonthKey(now);
      const calc = payload.perk
        ? computeDiscount(payload.perk, payload.fare, dateKey)
        : { eligible: true, discountAmount: 0, paidAmount: payload.fare };

      const log: RideLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now.toISOString(),
        dateKey,
        monthKey,
        perkId: payload.perk?.id ?? null,
        perkName: payload.perk?.name ?? '原价乘车',
        category: payload.perk?.category ?? 'none',
        originalFare: payload.fare,
        discountAmount: calc.discountAmount,
        paidAmount: calc.paidAmount,
        routeLabel: payload.routeLabel,
        note: payload.note || undefined,
      };

      setState((prev) => ({
        ...prev,
        logs: [log, ...prev.logs],
        perks: payload.perk
          ? prev.perks.map((p) =>
              p.id === payload.perk!.id ? { ...p, usedCount: p.usedCount + 1 } : p
            )
          : prev.perks,
      }));

      const undo = () => {
        setState((prev) => ({
          ...prev,
          logs: prev.logs.filter((l) => l.id !== log.id),
          perks: payload.perk
            ? prev.perks.map((p) =>
                p.id === payload.perk!.id
                  ? { ...p, usedCount: Math.max(0, p.usedCount - 1) }
                  : p
              )
            : prev.perks,
        }));
        setToast(null);
      };

      const msg =
        calc.discountAmount > 0
          ? `已记一笔，本次省 ¥${formatYuan(calc.discountAmount)}`
          : `已记一笔原价 ¥${formatYuan(payload.fare)}`;
      showToast(msg, undo);
    },
    [showToast]
  );

  const handleQuickLog = useCallback(
    (perk: Perk | null) => {
      recordRide({ perk, fare: state.settings.singleFare, routeLabel: route.label });
    },
    [recordRide, route.label, state.settings.singleFare]
  );

  const handleToggleClaim = useCallback(
    (perkId: string) => {
      setState((prev) => ({
        ...prev,
        perks: prev.perks.map((p) =>
          p.id === perkId ? { ...p, claimedToday: !p.claimedToday } : p
        ),
      }));
    },
    []
  );

  const handleToggleEnabled = useCallback((perkId: string) => {
    setState((prev) => ({
      ...prev,
      perks: prev.perks.map((p) => (p.id === perkId ? { ...p, enabled: !p.enabled } : p)),
    }));
  }, []);

  const handleSavePerk = useCallback(
    (perk: Perk) => {
      setState((prev) => {
        const exists = prev.perks.some((p) => p.id === perk.id);
        return {
          ...prev,
          perks: exists
            ? prev.perks.map((p) => (p.id === perk.id ? perk : p))
            : [perk, ...prev.perks],
        };
      });
      setEditingPerk(undefined);
      showToast('已保存渠道规则');
    },
    [showToast]
  );

  const handleDeletePerk = useCallback(
    (perkId: string) => {
      setState((prev) => ({
        ...prev,
        perks: prev.perks.filter((p) => p.id !== perkId),
      }));
      showToast('已删除该活动');
    },
    [showToast]
  );

  const handleDeleteLog = useCallback(
    (logId: string) => {
      const now = new Date();
      setState((prev) => {
        const target = prev.logs.find((l) => l.id === logId);
        if (!target) return prev;
        const logDate = new Date(target.timestamp);
        const perks = target.perkId
          ? prev.perks.map((p) => {
              if (p.id !== target.perkId) return p;
              const samePeriod =
                getResetKey(p.period, logDate) === getResetKey(p.period, now);
              return samePeriod ? { ...p, usedCount: Math.max(0, p.usedCount - 1) } : p;
            })
          : prev.perks;
        return {
          ...prev,
          logs: prev.logs.filter((l) => l.id !== logId),
          perks,
        };
      });
      showToast('已删除记录');
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback((patch: Partial<Settings>) => {
    setState((prev) => ({
      ...prev,
      settings: updateSettings(prev.settings, patch),
    }));
  }, []);

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(label);
      } catch {
        showToast('复制失败，请手动查看路径');
      }
    },
    [showToast]
  );

  const handleImportBackup = useCallback(
    (raw: string) => {
      try {
        const imported = importBackupJson(raw, new Date());
        setSwappedPeriod(null);
        setState(imported);
        showToast('备份已恢复');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '导入失败');
      }
    },
    [showToast]
  );

  const handleResetDefaults = useCallback(() => {
    setSwappedPeriod(null);
    setState(createDefaultState(new Date()));
    showToast('已恢复默认预设数据');
  }, [showToast]);

  const handlePromptInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      showToast('已发起安装到主屏幕');
    }
  }, [deferredPrompt, showToast]);

  const now = new Date();
  const dateBadge = `${now.getMonth() + 1}月${now.getDate()}日 · 周${WEEKDAY_LABELS[getIsoWeekday(now)]}`;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[#F4F6F9] sm:shadow-[0_0_40px_rgba(15,23,42,0.08)]">
      {/* 顶部栏 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 px-4 pt-safe pb-3 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0A66C2] text-white shadow-sm">
              <TrainFront className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-tight text-slate-900">甬铁省省</h1>
              <p className="text-[11px] leading-tight text-slate-500">宁波地铁通勤薅羊毛助手</p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
            {dateBadge}
          </span>
        </div>
      </header>

      {/* 前台提醒横幅 */}
      {banner && (
        <div className="mx-4 mt-3 flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="leading-relaxed">{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 主内容 */}
      <main className="flex-1 px-4 py-4 pb-24">
        {activeTab === 'today' && (
          <TodayTab
            route={route}
            manual={manual}
            onSwap={() => setSwappedPeriod(manual ? null : period.key)}
            onEnableInline={() => handleUpdateSettings({ inlineJourney: true })}
            onEditStations={() => setEditingStations(true)}
            perks={state.perks}
            logs={state.logs}
            settings={state.settings}
            transferTimer={state.transferTimer}
            onQuickLog={handleQuickLog}
            onOpenCustomLog={(perkId) => setQuickLogPerkId(perkId ?? null)}
            onToggleClaim={handleToggleClaim}
            onStartTransferTimer={() =>
              setState((prev) => ({ ...prev, transferTimer: { startedAt: Date.now() } }))
            }
            onClearTransferTimer={() =>
              setState((prev) => ({ ...prev, transferTimer: { startedAt: null } }))
            }
            onCopyText={handleCopyText}
            onGoPerks={() => setActiveTab('perks')}
          />
        )}

        {activeTab === 'perks' && (
          <PerksTab
            perks={state.perks}
            onToggleEnabled={handleToggleEnabled}
            onAddPerk={() => setEditingPerk(null)}
            onEditPerk={(perk) => setEditingPerk(perk)}
            onDeletePerk={handleDeletePerk}
          />
        )}

        {activeTab === 'ledger' && (
          <LedgerTab
            logs={state.logs}
            onOpenCustomLog={() => setQuickLogPerkId(null)}
            onDeleteLog={handleDeleteLog}
          />
        )}

        {activeTab === 'reminders' && (
          <RemindersTab
            onEditStations={() => setEditingStations(true)}
            state={state}
            perks={state.perks}
            settings={state.settings}
            canInstall={Boolean(deferredPrompt)}
            onPromptInstall={handlePromptInstall}
            onUpdateSettings={handleUpdateSettings}
            onNotifyStatus={(msg) => showToast(msg)}
            onImportBackup={handleImportBackup}
            onResetDefaults={handleResetDefaults}
          />
        )}
      </main>

      {/* 底部导航 */}
      <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-slate-200/80 bg-white/95 pb-safe backdrop-blur-md">
        <div className="grid grid-cols-4">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition ${
                  active ? 'text-[#0A66C2]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast 提示 */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={toast.undo}
              className="shrink-0 font-semibold text-amber-300 hover:text-amber-200"
            >
              撤销
            </button>
          )}
        </div>
      )}

      {editingStations && (
        <StationDialog
          pair={state.settings}
          onClose={() => setEditingStations(false)}
          onSave={pair => {
            handleUpdateSettings(pair);
            setSwappedPeriod(null);
            setEditingStations(false);
            showToast(pair.singleFare ? `已保存路线 · 单程 ¥${formatYuan(pair.singleFare)}` : '已清除常用站和路线票价');
          }}
        />
      )}

      {/* 新增/编辑渠道弹窗 */}
      {editingPerk !== undefined && (
        <PerkModal
          initialPerk={editingPerk}
          singleFare={state.settings.singleFare}
          onClose={() => setEditingPerk(undefined)}
          onSave={handleSavePerk}
        />
      )}

      {/* 自定义记乘车弹窗 */}
      {quickLogPerkId !== undefined && (
        <QuickLogModal
          initialRoute={route.label}
          perks={state.perks}
          settings={state.settings}
          initialPerkId={quickLogPerkId}
          onClose={() => setQuickLogPerkId(undefined)}
          onSubmit={(payload) => {
            recordRide(payload);
            setQuickLogPerkId(undefined);
          }}
        />
      )}
    </div>
  );
}
