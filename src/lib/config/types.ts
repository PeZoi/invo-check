export type BillingCycle = 'month' | 'year';

export interface PlanFeatures {
  view_table: boolean;
  raw_sheet: boolean;
  custom_export: boolean;
  search_sheets: boolean;
  edit_invoice_identity: boolean;
}

export interface PlanConfig {
  code: 'free' | 'pro';
  name: string;
  invoiceLimit: number | null;
  reconcileLimit: number | null;
  historyMonths: number | null;
  features: PlanFeatures;
  updatedAt: string | null;
}

export interface AutoPromotionSummary {
  id: string;
  name: string;
  kind: 'percent' | 'amount';
  value: number;
  startsAt: string;
  endsAt: string;
  maxUses: number | null;
  used: number;
  remainingUses: number | null;
  discountAmount: number;
  finalAmount: number;
}

export interface MaintenanceModeConfig {
  enabled: boolean;
  message: string;
}

export interface TopAnnouncementConfig {
  enabled: boolean;
  text: string;
  href: string;
  tone: 'info' | 'warning' | 'success';
}

export interface PlanChangeNoticeConfig {
  enabled: boolean;
  title: string;
  body: string;
  effectiveAt: string | null;
}

export interface PublicAppSettings {
  maxFreeAccountsPerDevice: number;
  allowSignups: boolean;
  maintenanceMode: MaintenanceModeConfig;
  topAnnouncement: TopAnnouncementConfig;
  paymentOrderTtlMinutes: number;
  currentTermsVersion: string;
  planChangeNotice: PlanChangeNoticeConfig;
}

export interface PublicRuntimeConfig {
  plans: {
    free: PlanConfig;
    pro: PlanConfig;
  };
  prices: {
    month: number;
    year: number;
  };
  autoPromotions: {
    month: AutoPromotionSummary | null;
    year: AutoPromotionSummary | null;
  };
  settings: PublicAppSettings;
}

export interface RuntimeRateConfig {
  maxAuthEmailsPerHour: number;
  paymentOrderTtlMinutes: number;
  maxDiscountPercent: number;
}

export const DEFAULT_FREE_FEATURES: PlanFeatures = {
  view_table: false,
  raw_sheet: false,
  custom_export: false,
  search_sheets: false,
  edit_invoice_identity: false,
};

export const DEFAULT_PRO_FEATURES: PlanFeatures = {
  view_table: true,
  raw_sheet: true,
  custom_export: true,
  search_sheets: true,
  edit_invoice_identity: true,
};

export function parsePlanFeatures(raw: unknown, fallback: PlanFeatures): PlanFeatures {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  return {
    view_table:
      typeof obj.view_table === 'boolean' ? obj.view_table : fallback.view_table,
    raw_sheet:
      typeof obj.raw_sheet === 'boolean' ? obj.raw_sheet : fallback.raw_sheet,
    custom_export:
      typeof obj.custom_export === 'boolean' ? obj.custom_export : fallback.custom_export,
    search_sheets:
      typeof obj.search_sheets === 'boolean' ? obj.search_sheets : fallback.search_sheets,
    edit_invoice_identity:
      typeof obj.edit_invoice_identity === 'boolean'
        ? obj.edit_invoice_identity
        : fallback.edit_invoice_identity,
  };
}

export function formatLimitLabel(limit: number | null, unit: string): string {
  if (limit === null) return 'Không giới hạn';
  return `${limit} ${unit}`;
}

export function formatHistoryLabel(months: number | null): string {
  if (months === null) return 'Toàn bộ thời gian';
  return `${months} tháng gần nhất`;
}

export function computeYearlySavings(monthAmount: number, yearAmount: number): number {
  return Math.max(0, monthAmount * 12 - yearAmount);
}

export function computeMonthlyEquivalent(yearAmount: number): number {
  return Math.round(yearAmount / 12 / 100) * 100;
}

export const CONFIG_CACHE_TAGS = {
  ALL: 'public-config',
  PLANS: 'plans',
  PRICES: 'prices',
  PROMOTIONS: 'promotions',
  SETTINGS: 'settings',
  CONTENT: 'content',
} as const;

export type ConfigCacheTag = (typeof CONFIG_CACHE_TAGS)[keyof typeof CONFIG_CACHE_TAGS];
