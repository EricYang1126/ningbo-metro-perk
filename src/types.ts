export type PerkCategory = 'unionpay' | 'ecny' | 'ewallet' | 'transfer' | 'custom';

export type ResetPeriod = 'daily' | 'weekly' | 'monthly' | 'none';

export type DiscountType = 'fixed' | 'percent';

export interface Perk {
  id: string;
  name: string;
  category: PerkCategory;
  enabled: boolean;
  discountType: DiscountType;
  /** fixed: 减免金额(元)，如 1.99；percent: 折扣系数，如 0.95 表示 95 折 */
  discountValue: number;
  /** 满减门槛(元)，如 2 表示满 2 元可用 */
  minFare: number;
  /** 百分比折扣时的单次封顶优惠金额(元) */
  maxDiscount?: number;
  period: ResetPeriod;
  /** 0 表示不限次数 */
  quotaLimit: number;
  usedCount: number;
  /** 当前周期内是否已领券/已抢名额 */
  claimedToday: boolean;
  /** 是否需要用户先领券/抢名额 */
  needsClaim: boolean;
  /** HH:MM */
  claimReminderTime?: string;
  /** 1=周一 ... 7=周日 */
  claimReminderDays?: number[];
  /** 每月提醒日 1-28（适用于 monthly 周期） */
  monthlyDay?: number;
  /** 打开/领券路径提示 */
  entryPath: string;
  notes: string;
  /** YYYY-MM-DD */
  expiresAt?: string;
  /** 记录上一次自动重置的周期键 */
  lastResetKey: string;
  isPreset?: boolean;
}

export interface RideLog {
  id: string;
  timestamp: string;
  dateKey: string;
  monthKey: string;
  perkId: string | null;
  perkName: string;
  category: PerkCategory | 'none';
  originalFare: number;
  discountAmount: number;
  paidAmount: number;
  routeLabel: string;
  note?: string;
}

export interface Settings {
  singleFare: number;
  routeFares?: Record<string, number>;
  ridesPerDay: number;
  workdays: number[];
  originStation: string;
  destStation: string;
  inlineJourney?: boolean;
  morningCommuteTime: string;
  eveningCommuteTime: string;
  notificationsEnabled: boolean;
  lastNotifiedMap: Record<string, string>;
}

export interface TransferTimer {
  startedAt: number | null;
}

export interface AppState {
  version: 1;
  perks: Perk[];
  logs: RideLog[];
  settings: Settings;
  transferTimer: TransferTimer;
}

export type TabKey = 'today' | 'perks' | 'ledger' | 'reminders';

export const CATEGORY_META: Record<
  PerkCategory,
  { label: string; shortLabel: string; badgeClass: string; barColor: string }
> = {
  unionpay: {
    label: '云闪付 / 银行卡',
    shortLabel: '云闪付/银行',
    badgeClass: 'bg-red-50 text-red-700 ring-1 ring-red-200/80',
    barColor: '#DC2626',
  },
  ecny: {
    label: '数字人民币',
    shortLabel: '数字人民币',
    badgeClass: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80',
    barColor: '#0A66C2',
  },
  ewallet: {
    label: '支付宝 / 微信',
    shortLabel: '支付宝/微信',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
    barColor: '#059669',
  },
  transfer: {
    label: '换乘 / 兜底',
    shortLabel: '换乘/兜底',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
    barColor: '#D97706',
  },
  custom: {
    label: '自定义',
    shortLabel: '自定义',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    barColor: '#475569',
  },
};

export const PERIOD_LABEL: Record<ResetPeriod, string> = {
  daily: '每日重置',
  weekly: '每周重置',
  monthly: '每月重置',
  none: '长期有效',
};

export const WEEKDAY_LABELS: Record<number, string> = {
  1: '一',
  2: '二',
  3: '三',
  4: '四',
  5: '五',
  6: '六',
  7: '日',
};
