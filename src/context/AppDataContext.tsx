'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, type AppSettings, type Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import {
  clearAllStorage,
  getStorageUsageBytes,
  loadInvoices,
  loadReconciliationHistory,
  loadSettings,
  saveInvoices,
  saveReconciliationHistory,
  saveSettings,
} from '@/lib/storage/adapter';
import {
  clearAllInvoicePreviews,
  deleteInvoicePreviewImages,
} from '@/lib/storage/pdf-preview-cache';
import type { BackupPayload } from '@/lib/storage/backup';
import {
  deriveAccountingMonth,
  generateId,
  getCurrentAccountingMonth,
  isValidAccountingMonth,
  normalizeInvoiceNo,
} from '@/lib/utils/format';

export type MonthFilterValue = string; // "YYYY-MM" hoặc "ALL"

interface AppDataContextValue {
  hydrated: boolean;
  invoices: Invoice[];
  settings: AppSettings;
  reconciliationHistory: ReconciliationSummarySnapshot[];
  selectedMonth: MonthFilterValue;
  setSelectedMonth: (month: MonthFilterValue) => void;
  availableMonths: string[];
  storageBytes: number;
  addInvoices: (
    items: Array<
      Omit<Invoice, 'id' | 'accountingMonth' | 'createdAt' | 'updatedAt'> & {
        accountingMonth?: string;
      }
    >
  ) => Invoice[];
  updateInvoice: (
    id: string,
    patch: Partial<Omit<Invoice, 'id' | 'createdAt'>>
  ) => void;
  deleteInvoices: (ids: string[]) => void;
  restoreInvoices: (items: Invoice[]) => void;
  bulkChangeMonth: (ids: string[], targetMonth: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  saveReconciliationSnapshot: (snapshot: Omit<ReconciliationSummarySnapshot, 'id'>) => void;
  importBackup: (payload: BackupPayload, mode: 'replace' | 'merge') => void;
  resetAllData: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [reconciliationHistory, setReconciliationHistory] = useState<
    ReconciliationSummarySnapshot[]
  >([]);
  const [selectedMonth, setSelectedMonth] = useState<MonthFilterValue>(
    getCurrentAccountingMonth()
  );
  const [storageBytes, setStorageBytes] = useState(0);

  const refreshStorageUsage = useCallback(() => {
    setStorageBytes(getStorageUsageBytes());
  }, []);

  useEffect(() => {
    const storedInvoices = loadInvoices();
    const storedSettings = loadSettings();
    const storedHistory = loadReconciliationHistory();

    setInvoices(storedInvoices);
    setSettings(storedSettings);
    setReconciliationHistory(storedHistory);

    // Nếu đã có dữ liệu nhưng tháng hiện tại chưa có hoá đơn, tự chọn tháng mới nhất có dữ liệu
    if (storedInvoices.length > 0) {
      const current = getCurrentAccountingMonth();
      const hasCurrent = storedInvoices.some((i) => i.accountingMonth === current);
      if (!hasCurrent) {
        const latestMonth = [...storedInvoices]
          .map((i) => i.accountingMonth)
          .sort()
          .pop();
        if (latestMonth) {
          setSelectedMonth(latestMonth);
        }
      }
    }

    setStorageBytes(getStorageUsageBytes());
    setHydrated(true);
  }, []);

  const availableMonths = useMemo(() => {
    const monthSet = new Set<string>();
    monthSet.add(getCurrentAccountingMonth());
    for (const inv of invoices) {
      if (inv.accountingMonth) monthSet.add(inv.accountingMonth);
    }
    for (const rec of reconciliationHistory) {
      if (rec.accountingMonth) monthSet.add(rec.accountingMonth);
    }
    if (selectedMonth && selectedMonth !== 'ALL') {
      monthSet.add(selectedMonth);
    }
    return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  }, [invoices, reconciliationHistory, selectedMonth]);

  const addInvoices = useCallback(
    (
      items: Array<
        Omit<Invoice, 'id' | 'accountingMonth' | 'createdAt' | 'updatedAt'> & {
          accountingMonth?: string;
        }
      >
    ): Invoice[] => {
      const nowIso = new Date().toISOString();
      const created: Invoice[] = items.map((item) => {
        const addedAt = item.addedAt || nowIso;
        const accountingMonth = isValidAccountingMonth(item.accountingMonth)
          ? item.accountingMonth
          : deriveAccountingMonth(item.invoiceDate, addedAt);
        return {
          ...item,
          id: generateId(),
          addedAt,
          accountingMonth,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      });

      setInvoices((prev) => {
        const next = [...created, ...prev];
        saveInvoices(next);
        return next;
      });
      setTimeout(refreshStorageUsage, 0);
      return created;
    },
    [refreshStorageUsage]
  );

  const updateInvoice = useCallback(
    (id: string, patch: Partial<Omit<Invoice, 'id' | 'createdAt'>>) => {
      const nowIso = new Date().toISOString();
      setInvoices((prev) => {
        const next = prev.map((inv) => {
          if (inv.id !== id) return inv;
          const addedAt = patch.addedAt ?? inv.addedAt;
          const nextAccountingMonth = isValidAccountingMonth(patch.accountingMonth)
            ? patch.accountingMonth
            : inv.accountingMonth;
          return {
            ...inv,
            ...patch,
            addedAt,
            accountingMonth: nextAccountingMonth,
            updatedAt: nowIso,
          };
        });
        saveInvoices(next);
        return next;
      });
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const deleteInvoices = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      setInvoices((prev) => {
        const next = prev.filter((inv) => !idSet.has(inv.id));
        saveInvoices(next);
        return next;
      });
      void deleteInvoicePreviewImages(ids);
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const restoreInvoices = useCallback(
    (items: Invoice[]) => {
      if (items.length === 0) return;
      setInvoices((prev) => {
        const existingIds = new Set(prev.map((i) => i.id));
        const uniqueIncoming = items.filter((i) => !existingIds.has(i.id));
        if (uniqueIncoming.length === 0) return prev;
        const next = [...uniqueIncoming, ...prev];
        saveInvoices(next);
        return next;
      });
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const bulkChangeMonth = useCallback(
    (ids: string[], targetMonth: string) => {
      if (!isValidAccountingMonth(targetMonth)) return;

      const idSet = new Set(ids);
      const nowIso = new Date().toISOString();

      setInvoices((prev) => {
        const next = prev.map((inv) => {
          if (!idSet.has(inv.id)) return inv;
          return {
            ...inv,
            accountingMonth: targetMonth,
            updatedAt: nowIso,
          };
        });
        saveInvoices(next);
        return next;
      });
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveSettings(next);
        return next;
      });
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const saveReconciliationSnapshot = useCallback(
    (snapshot: Omit<ReconciliationSummarySnapshot, 'id'>) => {
      const full: ReconciliationSummarySnapshot = {
        ...snapshot,
        id: generateId(),
      };
      setReconciliationHistory((prev) => {
        const next = [full, ...prev].slice(0, 60);
        saveReconciliationHistory(next);
        return next;
      });
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const importBackup = useCallback(
    (payload: BackupPayload, mode: 'replace' | 'merge') => {
      if (mode === 'replace') {
        setInvoices(payload.invoices);
        saveInvoices(payload.invoices);

        if (payload.settings) {
          const mergedSettings = { ...DEFAULT_SETTINGS, ...payload.settings };
          setSettings(mergedSettings);
          saveSettings(mergedSettings);
        }

        const hist = payload.reconciliationHistory || [];
        setReconciliationHistory(hist);
        saveReconciliationHistory(hist);
      } else {
        setInvoices((prev) => {
          const existingIds = new Set(prev.map((i) => i.id));
          const existingMonthNo = new Set(
            prev.map((i) => `${i.accountingMonth}::${normalizeInvoiceNo(i.invoiceNumber)}`)
          );
          const merged = [
            ...payload.invoices.filter(
              (i) =>
                !existingIds.has(i.id) &&
                !existingMonthNo.has(`${i.accountingMonth}::${normalizeInvoiceNo(i.invoiceNumber)}`)
            ),
            ...prev,
          ];
          saveInvoices(merged);
          return merged;
        });

        setReconciliationHistory((prev) => {
          const existingIds = new Set(prev.map((h) => h.id));
          const merged = [
            ...(payload.reconciliationHistory || []).filter((h) => !existingIds.has(h.id)),
            ...prev,
          ].slice(0, 60);
          saveReconciliationHistory(merged);
          return merged;
        });
      }
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const resetAllData = useCallback(() => {
    clearAllStorage();
    void clearAllInvoicePreviews();
    setInvoices([]);
    setSettings(DEFAULT_SETTINGS);
    setReconciliationHistory([]);
    setSelectedMonth(getCurrentAccountingMonth());
    setTimeout(refreshStorageUsage, 0);
  }, [refreshStorageUsage]);

  const value = useMemo<AppDataContextValue>(
    () => ({
      hydrated,
      invoices,
      settings,
      reconciliationHistory,
      selectedMonth,
      setSelectedMonth,
      availableMonths,
      storageBytes,
      addInvoices,
      updateInvoice,
      deleteInvoices,
      restoreInvoices,
      bulkChangeMonth,
      updateSettings,
      saveReconciliationSnapshot,
      importBackup,
      resetAllData,
    }),
    [
      hydrated,
      invoices,
      settings,
      reconciliationHistory,
      selectedMonth,
      availableMonths,
      storageBytes,
      addInvoices,
      updateInvoice,
      deleteInvoices,
      restoreInvoices,
      bulkChangeMonth,
      updateSettings,
      saveReconciliationSnapshot,
      importBackup,
      resetAllData,
    ]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData phải được dùng bên trong AppDataProvider');
  }
  return ctx;
}
