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
import type { BackupPayload } from '@/lib/storage/backup';
import { createDemoDataset } from '@/lib/utils/demo-data';
import {
  generateId,
  getCurrentAccountingMonth,
  toAccountingMonth,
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
    items: Array<Omit<Invoice, 'id' | 'accountingMonth' | 'createdAt' | 'updatedAt'>>
  ) => Invoice[];
  updateInvoice: (
    id: string,
    patch: Partial<Omit<Invoice, 'id' | 'createdAt'>>
  ) => void;
  deleteInvoices: (ids: string[]) => void;
  bulkChangeMonth: (ids: string[], targetMonth: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  saveReconciliationSnapshot: (snapshot: Omit<ReconciliationSummarySnapshot, 'id'>) => void;
  importBackup: (payload: BackupPayload, mode: 'replace' | 'merge') => void;
  loadDemoData: () => void;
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
      items: Array<Omit<Invoice, 'id' | 'accountingMonth' | 'createdAt' | 'updatedAt'>>
    ): Invoice[] => {
      const nowIso = new Date().toISOString();
      const created: Invoice[] = items.map((item) => {
        const addedAt = item.addedAt || nowIso;
        return {
          ...item,
          id: generateId(),
          addedAt,
          accountingMonth: toAccountingMonth(addedAt),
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
          return {
            ...inv,
            ...patch,
            addedAt,
            accountingMonth: toAccountingMonth(addedAt),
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
      setTimeout(refreshStorageUsage, 0);
    },
    [refreshStorageUsage]
  );

  const bulkChangeMonth = useCallback(
    (ids: string[], targetMonth: string) => {
      const [yearStr, monthStr] = targetMonth.split('-');
      const targetYear = Number.parseInt(yearStr, 10);
      const targetMonthNum = Number.parseInt(monthStr, 10);
      if (!targetYear || !targetMonthNum) return;

      const idSet = new Set(ids);
      const nowIso = new Date().toISOString();

      setInvoices((prev) => {
        const next = prev.map((inv) => {
          if (!idSet.has(inv.id)) return inv;
          const oldDate = new Date(inv.addedAt);
          const maxDay = new Date(targetYear, targetMonthNum, 0).getDate();
          const day = Math.min(oldDate.getDate() || 1, maxDay);
          const shifted = new Date(
            targetYear,
            targetMonthNum - 1,
            day,
            oldDate.getHours(),
            oldDate.getMinutes(),
            oldDate.getSeconds()
          );
          const newAddedAt = shifted.toISOString();
          return {
            ...inv,
            addedAt: newAddedAt,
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
          const merged = [
            ...payload.invoices.filter((i) => !existingIds.has(i.id)),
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

  const loadDemoData = useCallback(() => {
    const demo = createDemoDataset();
    setInvoices(demo.invoices);
    saveInvoices(demo.invoices);
    setSettings(demo.settings);
    saveSettings(demo.settings);
    setReconciliationHistory(demo.history);
    saveReconciliationHistory(demo.history);
    setSelectedMonth('2026-10');
    setTimeout(refreshStorageUsage, 0);
  }, [refreshStorageUsage]);

  const resetAllData = useCallback(() => {
    clearAllStorage();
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
      bulkChangeMonth,
      updateSettings,
      saveReconciliationSnapshot,
      importBackup,
      loadDemoData,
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
      bulkChangeMonth,
      updateSettings,
      saveReconciliationSnapshot,
      importBackup,
      loadDemoData,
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
