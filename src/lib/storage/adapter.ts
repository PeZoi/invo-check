import { DEFAULT_SETTINGS, type AppSettings, type Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';

export const STORAGE_KEYS = {
  invoices: 'invocheck:v1:invoices',
  settings: 'invocheck:v1:settings',
  reconciliations: 'invocheck:v1:reconciliations',
} as const;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadInvoices(): Invoice[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.invoices);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Invoice[]) : [];
  } catch {
    return [];
  }
}

export function saveInvoices(invoices: Invoice[]): boolean {
  if (!isBrowser()) return false;
  try {
    window.localStorage.setItem(STORAGE_KEYS.invoices, JSON.stringify(invoices));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(): AppSettings {
  if (!isBrowser()) return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      defaultOwnerNames: Array.isArray(parsed.defaultOwnerNames)
        ? parsed.defaultOwnerNames
        : DEFAULT_SETTINGS.defaultOwnerNames,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): boolean {
  if (!isBrowser()) return false;
  try {
    window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadReconciliationHistory(): ReconciliationSummarySnapshot[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.reconciliations);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ReconciliationSummarySnapshot[]) : [];
  } catch {
    return [];
  }
}

export function saveReconciliationHistory(history: ReconciliationSummarySnapshot[]): boolean {
  if (!isBrowser()) return false;
  try {
    window.localStorage.setItem(STORAGE_KEYS.reconciliations, JSON.stringify(history));
    return true;
  } catch {
    return false;
  }
}

export function clearAllStorage(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(STORAGE_KEYS.invoices);
  window.localStorage.removeItem(STORAGE_KEYS.settings);
  window.localStorage.removeItem(STORAGE_KEYS.reconciliations);
}

/**
 * Ước tính dung lượng đang dùng (bytes) trên localStorage của ứng dụng.
 */
export function getStorageUsageBytes(): number {
  if (!isBrowser()) return 0;
  let total = 0;
  for (const key of Object.values(STORAGE_KEYS)) {
    const val = window.localStorage.getItem(key);
    if (val) {
      total += (key.length + val.length) * 2; // UTF-16
    }
  }
  return total;
}
