import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Bell,
  CalendarPlus,
  Download,
  RotateCcw,
  Smartphone,
  Upload,
} from 'lucide-react';
import { WEEKDAY_LABELS, type AppState, type Perk, type Settings } from '../types';
import { buildReminderItems, downloadTextFile, generateIcs } from '../lib/ics';
import { exportBackupJson } from '../lib/storage';

interface RemindersTabProps {
  state: AppState;
  perks: Perk[];
  settings: Settings;
  canInstall: boolean;
  onPromptInstall: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onNotifyStatus: (msg: string) => void;
  onImportBackup: (rawJson: string) => void;
  onResetDefaults: () => void;
}

export default function RemindersTab({
  state,
  perks,
  settings,
  canInstall,
  onPromptInstall,
  onUpdateSettings,
  onNotifyStatus,
  onImportBackup,
  onResetDefaults,
}: RemindersTabProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [includeMorning, setIncludeMorning] = useState(true);
  const [includeEvening, setIncludeEvening] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

  const remindablePerks = useMemo(
    () => perks.filter((p) => p.enabled && p.claimReminderTime),
    [perks]
  );

  const [selectedPerkIds, setSelectedPerkIds] = useState<string[]>(() =>
    perks.filter((p) => p.enabled && p.claimReminderTime).map((p) => p.id)
  );

  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  const permission = notificationSupported ? Notification.permission : 'unsupported';

  function toggleWorkday(day: number) {
    const next = settings.workdays.includes(day)
      ? settings.workdays.filter((d) => d !== day)
      : [...settings.workdays, day].sort((a, b) => a - b);
    onUpdateSettings({ workdays: next });
  }

  function togglePerkId(id: string) {
    setSelectedPerkIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleRequestPermission() {
    if (!notificationSupported) {
      onNotifyStatus('当前浏览器不支持系统通知，推荐使用下方「导出日历提醒 (.ics)」。');
      return;
    }
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      onNotifyStatus('已开启浏览器通知权限。');
    } else {
      onUpdateSettings({ notificationsEnabled: false });
      onNotifyStatus('通知权限未授予，你可以在系统设置中修改，或使用日历提醒。');
    }
  }

  function handleSendTestNotification() {
    if (!notificationSupported || Notification.permission !== 'granted') {
      onNotifyStatus('请先点击「申请通知权限」。');
      return;
    }
    new Notification('甬铁省省 · 测试提醒', {
      body: `单程参考 ¥${settings.singleFare.toFixed(2)}，进站前记得先看今日首选立减渠道。`,
      icon: './icons/icon-192.png',
    });
    onNotifyStatus('已发送一条测试通知。');
  }

  function handleExportIcs() {
    const items = buildReminderItems(settings, perks, {
      includeMorning,
      includeEvening,
      selectedPerkIds,
    });
    if (items.length === 0) {
      onNotifyStatus('请至少勾选一项要导出的提醒。');
      return;
    }
    const ics = generateIcs(items, new Date());
    downloadTextFile('ningbo-metro-reminders.ics', ics, 'text/calendar;charset=utf-8');
    onNotifyStatus(`已导出 ${items.length} 条提醒到日历文件 (.ics)`);
  }

  function handleExportJson() {
    const json = exportBackupJson(state);
    downloadTextFile('ningbo-metro-perk-backup.json', json, 'application/json;charset=utf-8');
    onNotifyStatus('已导出 JSON 备份文件。');
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  }

  return (
    <div className="space-y-4">
      {/* 通勤基础设置 */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <h2 className="text-sm font-bold text-slate-900">通勤参数设置</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <label className="block text-[11px] font-medium text-slate-500">单程票价 (元)</label>
            <input
              type="number"
              min="2"
              max="20"
              step="1"
              value={settings.singleFare}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v > 0) onUpdateSettings({ singleFare: v });
              }}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500">每日乘车次数</label>
            <input
              type="number"
              min="1"
              max="6"
              step="1"
              value={settings.ridesPerDay}
              onChange={(e) => {
                const v = Math.min(6, Math.max(1, Number(e.target.value) || 2));
                onUpdateSettings({ ridesPerDay: v });
              }}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0A66C2]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500">起点站 (可选)</label>
            <input
              type="text"
              value={settings.originStation}
              onChange={(e) => onUpdateSettings({ originStation: e.target.value })}
              placeholder="如：鼓楼"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500">终点站 (可选)</label>
            <input
              type="text"
              value={settings.destStation}
              onChange={(e) => onUpdateSettings({ destStation: e.target.value })}
              placeholder="如：东部新城"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500">早通勤提醒</label>
            <input
              type="time"
              value={settings.morningCommuteTime}
              onChange={(e) => onUpdateSettings({ morningCommuteTime: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500">晚通勤提醒</label>
            <input
              type="time"
              value={settings.eveningCommuteTime}
              onChange={(e) => onUpdateSettings({ eveningCommuteTime: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0A66C2]"
            />
          </div>
        </div>

        <div className="mt-3">
          <div className="mb-1.5 text-[11px] font-medium text-slate-500">通勤工作日</div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const active = settings.workdays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleWorkday(d)}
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
      </section>

      {/* 一键导出 .ics 日历提醒 */}
      <section className="rounded-2xl border border-[#0A66C2]/25 bg-blue-50/40 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <CalendarPlus className="h-4.5 w-4.5 text-[#0A66C2]" />
          <span>导出手机日历提醒（.ics，最稳准时）</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          纯前端网页在手机锁屏后台无法保证准时弹窗；把提醒导出为标准 .ics
          日历文件导入 iPhone / 安卓 / 飞书日历，就能到点准时响铃提醒。
        </p>

        <div className="mt-3 space-y-2 text-xs">
          <label className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
            <span>早通勤刷码提醒（{settings.morningCommuteTime}）</span>
            <input
              type="checkbox"
              checked={includeMorning}
              onChange={(e) => setIncludeMorning(e.target.checked)}
              className="h-4 w-4 accent-[#0A66C2]"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
            <span>晚通勤刷码提醒（{settings.eveningCommuteTime}）</span>
            <input
              type="checkbox"
              checked={includeEvening}
              onChange={(e) => setIncludeEvening(e.target.checked)}
              className="h-4 w-4 accent-[#0A66C2]"
            />
          </label>
          {remindablePerks.map((perk) => (
            <label
              key={perk.id}
              className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2"
            >
              <span className="truncate">
                {perk.name}（{perk.claimReminderTime}）
              </span>
              <input
                type="checkbox"
                checked={selectedPerkIds.includes(perk.id)}
                onChange={() => togglePerkId(perk.id)}
                className="h-4 w-4 shrink-0 accent-[#0A66C2]"
              />
            </label>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportIcs}
          className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0A66C2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#084f96] active:scale-[0.98]"
        >
          <CalendarPlus className="h-4 w-4" />
          导出日历提醒 (.ics)
        </button>
      </section>

      {/* 浏览器本地通知 */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Bell className="h-4 w-4 text-amber-600" />
            <span>网页前台通知</span>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              permission === 'granted'
                ? 'bg-emerald-50 text-emerald-700'
                : permission === 'denied'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {permission === 'granted'
              ? '已授权'
              : permission === 'denied'
                ? '已拒绝'
                : permission === 'unsupported'
                  ? '不支持'
                  : '未授权'}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          打开应用时每 30 秒检查一次是否到领券/通勤时间。iPhone 用户需先点「分享 →
          添加到主屏幕」后才能开启网页通知。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {permission !== 'granted' ? (
            <button
              type="button"
              onClick={handleRequestPermission}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
            >
              申请通知权限
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ notificationsEnabled: !settings.notificationsEnabled })
                }
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  settings.notificationsEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                {settings.notificationsEnabled ? '前台提醒：已开启' : '前台提醒：已暂停'}
              </button>
              <button
                type="button"
                onClick={handleSendTestNotification}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                发送测试通知
              </button>
            </>
          )}
        </div>
      </section>

      {/* 添加到主屏幕 + 数据备份 */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Smartphone className="h-4 w-4 text-[#0A66C2]" />
          <span>添加到手机桌面 & 数据备份</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          所有数据保存在本机浏览器中。{canInstall
            ? '可直接点击下方按钮安装为独立应用图标。'
            : 'iPhone：Safari 分享按钮 →「添加到主屏幕」；安卓 Chrome：右上角菜单 →「安装应用」。'}
        </p>

        {canInstall && (
          <button
            type="button"
            onClick={onPromptInstall}
            className="mt-2.5 w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white"
          >
            安装「甬铁省省」到主屏幕
          </button>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            导出备份 JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            导入备份 JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="mt-3 border-t border-slate-100 pt-3">
          {confirmReset ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-rose-600">将清空全部记录并恢复默认预设？</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-slate-600"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    setConfirmReset(false);
                  }}
                  className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                >
                  确认重置
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-rose-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              恢复默认预设数据
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
