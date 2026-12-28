import { DEFAULT_SETTINGS, type AppSettings, type Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { deriveAccountingMonth, isValidAccountingMonth } from '@/lib/utils/format';

export const STORAGE_KEYS = {
  invoices: 'invocheck:v1:invoices',
  settings: 'invocheck:v1:settings',
  reconciliations: 'invocheck:v1:reconciliations',
  lastBackupAt: 'invocheck:v1:lastBackupAt',
  visited: 'invocheck:v1:visited',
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
    if (!Array.isArray(parsed)) return [];
    // Tương thích ngược với dữ liệu cũ: giữ nguyên accountingMonth nếu đã lưu hợp lệ,
    // chỉ suy ra từ invoiceDate (fallback addedAt) nếu bản ghi bị thiếu/sai định dạng.
    return (parsed as Invoice[]).map((inv) => {
      if (isValidAccountingMonth(inv.accountingMonth)) {
        return inv;
      }
      return {
        ...inv,
        accountingMonth: deriveAccountingMonth(inv.invoiceDate, inv.addedAt),
      };
    });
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

export function loadLastBackupAt(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(STORAGE_KEYS.lastBackupAt) || null;
  } catch {
    return null;
  }
}

export function saveLastBackupAt(iso: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.lastBackupAt, iso);
    window.dispatchEvent(new CustomEvent('invocheck:backup-updated', { detail: iso }));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

export function hasVisitedBefore(): boolean {
  if (!isBrowser()) return false;
  try {
    if (window.localStorage.getItem(STORAGE_KEYS.visited) === '1') return true;
    // Người dùng cũ đã từng lưu hoá đơn, cấu hình hoặc lịch sử đối chiếu cũng tính là đã vào trước đó
    return Boolean(
      window.localStorage.getItem(STORAGE_KEYS.invoices) ||
        window.localStorage.getItem(STORAGE_KEYS.settings) ||
        window.localStorage.getItem(STORAGE_KEYS.reconciliations)
    );
  } catch {
    return false;
  }
}

export function markVisited(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.visited, '1');
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

export function clearAllStorage(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(STORAGE_KEYS.invoices);
  window.localStorage.removeItem(STORAGE_KEYS.settings);
  window.localStorage.removeItem(STORAGE_KEYS.reconciliations);
  window.localStorage.removeItem(STORAGE_KEYS.lastBackupAt);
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
