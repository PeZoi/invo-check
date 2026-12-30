'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, type AppSettings, type Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import type { BackupPayload } from '@/lib/storage/backup';
import { downloadBackupExcel } from '@/lib/storage/backup';
import { refreshAppDataAction } from '@/lib/data/bootstrap';
import {
  bulkChangeMonthAction,
  createInvoicesAction,
  deleteInvoicesAction,
  updateInvoiceAction,
  type CreateInvoiceInput,
} from '@/lib/data/invoices';
import { saveReconciliationSnapshotAction } from '@/lib/data/reconciliations';
import {
  acceptLatestTermsAction,
  deleteAllBusinessDataAction,
  recordBackupTimestampAction,
  updateSettingsAction,
} from '@/lib/data/settings';
import type { PublicRuntimeConfig } from '@/lib/config/types';
import {
  EMPTY_PLAN_SNAPSHOT,
  type AccountSnapshot,
  type AppBootstrapData,
  type DataActionResult,
  type PaymentOrderSummary,
  type PlanSnapshot,
} from '@/lib/data/types';
import {
  MOCK_PREVIEW_HISTORY,
  MOCK_PREVIEW_INVOICES,
} from '@/lib/preview/mock-data';
import {
  deriveAccountingMonth,
  getCurrentAccountingMonth,
  isValidAccountingMonth,
} from '@/lib/utils/format';

export type MonthFilterValue = string; // "YYYY-MM" hoặc "ALL"

interface AppDataContextValue {
  hydrated: boolean;
  authenticated: boolean;
  account: AccountSnapshot | null;
  plan: PlanSnapshot;
  runtimeConfig: PublicRuntimeConfig;
  invoices: Invoice[];
  settings: AppSettings;
  reconciliationHistory: ReconciliationSummarySnapshot[];
  paymentOrders: PaymentOrderSummary[];
  selectedMonth: MonthFilterValue;
  setSelectedMonth: (month: MonthFilterValue) => void;
  availableMonths: string[];
  /** Trạng thái chung: đang đồng bộ, lỗi mạng, phiên hết hạn */
  isRefreshing: boolean;
  networkError: string | null;
  sessionExpired: boolean;
  clearNetworkError: () => void;
  refreshData: () => Promise<void>;
  /** Các thao tác dữ liệu máy chủ */
  addInvoices: (
    items: Array<
      Omit<Invoice, 'id' | 'accountingMonth' | 'createdAt' | 'updatedAt'> & {
        accountingMonth?: string;
      }
    >
  ) => Promise<DataActionResult<{ addedCount: number; skippedDuplicates: number }>>;
  updateInvoice: (
    id: string,
    patch: Partial<Omit<Invoice, 'id' | 'createdAt'>>
  ) => Promise<DataActionResult<{ invoice: Invoice }>>;
  deleteInvoices: (ids: string[]) => Promise<DataActionResult<{ deletedIds: string[] }>>;
  bulkChangeMonth: (
    ids: string[],
    targetMonth: string
  ) => Promise<DataActionResult<{ updatedIds: string[]; targetMonth: string }>>;
  updateSettings: (
    patch: Partial<AppSettings>
  ) => Promise<DataActionResult<{ settings: AppSettings }>>;
  saveReconciliationSnapshot: (
    snapshot: Omit<ReconciliationSummarySnapshot, 'id'> & { fileHash?: string }
  ) => Promise<DataActionResult<{ reconciliationId: string }>>;
  importBackup: (
    payload: BackupPayload,
    mode: 'replace' | 'merge',
    selectedInvoiceIds?: Set<string>
  ) => Promise<DataActionResult<{ addedCount: number; skippedDuplicates: number }>>;
  resetAllData: (confirmText: string) => Promise<DataActionResult<{ deleted: true }>>;
  triggerServerBackupDownload: () => Promise<void>;
  acceptLatestTerms: () => Promise<DataActionResult<{ termsVersion: string; consentedAt: string }>>;
  setRecoveryEmailState: (next: { masked: string; verified: boolean } | null) => void;
  syncReconciliationState: (
    nextHistory: ReconciliationSummarySnapshot[],
    nextPlan: PlanSnapshot
  ) => void;
  /** Chế độ xem trước cho khách: tờ đăng nhập trượt lên 280ms khi bấm nút chức năng */
  guestPrompt: { open: boolean; actionLabel: string };
  openGuestPrompt: (actionLabel: string) => void;
  closeGuestPrompt: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function pickInitialMonth(invoices: Invoice[]): MonthFilterValue {
  const current = getCurrentAccountingMonth();
  if (invoices.length === 0) return current;
  if (invoices.some((i) => i.accountingMonth === current)) return current;
  const latest = [...invoices].map((i) => i.accountingMonth).sort().pop();
  return latest || current;
}

export function AppDataProvider({
  initialData,
  children,
}: {
  initialData: AppBootstrapData;
  children: React.ReactNode;
}) {
  const [authenticated, setAuthenticated] = useState(initialData.authenticated);
  const [account, setAccount] = useState<AccountSnapshot | null>(initialData.account);
  const [plan, setPlan] = useState<PlanSnapshot>(initialData.plan || EMPTY_PLAN_SNAPSHOT);
  const [runtimeConfig, setRuntimeConfig] = useState<PublicRuntimeConfig>(
    initialData.runtimeConfig
  );
  const [invoices, setInvoices] = useState<Invoice[]>(
    initialData.authenticated ? initialData.invoices : MOCK_PREVIEW_INVOICES
  );
  const [settings, setSettings] = useState<AppSettings>(
    initialData.settings || DEFAULT_SETTINGS
  );
  const [reconciliationHistory, setReconciliationHistory] = useState<
    ReconciliationSummarySnapshot[]
  >(
    initialData.authenticated
      ? initialData.reconciliationHistory
      : MOCK_PREVIEW_HISTORY
  );
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrderSummary[]>(
    initialData.paymentOrders
  );
  const [selectedMonth, setSelectedMonth] = useState<MonthFilterValue>(() =>
    pickInitialMonth(
      initialData.authenticated ? initialData.invoices : MOCK_PREVIEW_INVOICES
    )
  );

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [guestPrompt, setGuestPrompt] = useState<{ open: boolean; actionLabel: string }>({
    open: false,
    actionLabel: 'Đăng nhập để tiếp tục',
  });

  const openGuestPrompt = useCallback((actionLabel: string) => {
    setGuestPrompt({ open: true, actionLabel });
  }, []);

  const closeGuestPrompt = useCallback(() => {
    setGuestPrompt((prev) => ({ ...prev, open: false }));
  }, []);

  const handleActionOutcome = useCallback(<T,>(res: DataActionResult<T>): DataActionResult<T> => {
    if (!res.ok) {
      if (res.code === 'UNAUTHENTICATED') {
        setSessionExpired(true);
      } else if (res.code === 'NETWORK') {
        setNetworkError(res.error);
      }
    }
    return res;
  }, []);

  const refreshData = useCallback(async () => {
    if (!authenticated) return;
    setIsRefreshing(true);
    setNetworkError(null);
    try {
      const res = await refreshAppDataAction();
      if (!res.ok) {
        handleActionOutcome(res);
        return;
      }
      setAuthenticated(res.data.authenticated);
      setAccount(res.data.account);
      setPlan(res.data.plan);
      setRuntimeConfig(res.data.runtimeConfig);
      setInvoices(res.data.invoices);
      setSettings(res.data.settings);
      setReconciliationHistory(res.data.reconciliationHistory);
      setPaymentOrders(res.data.paymentOrders);
      setSessionExpired(false);
    } catch {
      setNetworkError('Mất kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setIsRefreshing(false);
    }
  }, [authenticated, handleActionOutcome]);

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
    async (
      items: Array<
        Omit<Invoice, 'id' | 'accountingMonth' | 'createdAt' | 'updatedAt'> & {
          accountingMonth?: string;
        }
      >
    ): Promise<DataActionResult<{ addedCount: number; skippedDuplicates: number }>> => {
      if (!authenticated) {
        openGuestPrompt('Lưu hoá đơn vào tài khoản');
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để lưu hoá đơn vào tài khoản.',
        };
      }

      const nowIso = new Date().toISOString();
      const payload: CreateInvoiceInput[] = items.map((item) => {
        const addedAt = item.addedAt || nowIso;
        const accountingMonth = isValidAccountingMonth(item.accountingMonth)
          ? item.accountingMonth
          : deriveAccountingMonth(item.invoiceDate, addedAt);
        return {
          invoiceNumber: item.invoiceNumber,
          invoiceSymbol: item.invoiceSymbol,
          sellerTaxCode: item.sellerTaxCode,
          buyerName: item.buyerName,
          buyerTaxCode: item.buyerTaxCode,
          totalAmount: item.totalAmount,
          preTaxAmount: item.preTaxAmount,
          vatAmount: item.vatAmount,
          invoiceDate: item.invoiceDate,
          accountingMonth,
          addedAt,
          sourceFileName: item.sourceFileName,
          sourcePages: item.sourcePages,
          note: item.note,
          isManual: item.isManual ?? item.sourceFileName === 'Nhập thủ công',
        };
      });

      try {
        const res = handleActionOutcome(await createInvoicesAction(payload));
        if (!res.ok) return res;
        setInvoices(res.data.invoices);
        setPlan(res.data.plan);
        return {
          ok: true,
          data: {
            addedCount: res.data.addedCount,
            skippedDuplicates: res.data.skippedDuplicates,
          },
        };
      } catch {
        const err = 'Không thể lưu hoá đơn do lỗi kết nối. Vui lòng thử lại.';
        setNetworkError(err);
        return { ok: false, code: 'NETWORK', error: err };
      }
    },
    [authenticated, openGuestPrompt, handleActionOutcome]
  );

  const updateInvoice = useCallback(
    async (
      id: string,
      patch: Partial<Omit<Invoice, 'id' | 'createdAt'>>
    ): Promise<DataActionResult<{ invoice: Invoice }>> => {
      if (!authenticated) {
        openGuestPrompt('Chỉnh sửa thông tin hoá đơn');
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để chỉnh sửa hoá đơn.',
        };
      }

      try {
        const res = handleActionOutcome(
          await updateInvoiceAction({
            id,
            invoiceNumber: patch.invoiceNumber,
            invoiceSymbol: patch.invoiceSymbol,
            sellerTaxCode: patch.sellerTaxCode,
            buyerName: patch.buyerName,
            buyerTaxCode: patch.buyerTaxCode,
            totalAmount: patch.totalAmount,
            preTaxAmount:
              'preTaxAmount' in patch ? (patch.preTaxAmount ?? null) : undefined,
            vatAmount: 'vatAmount' in patch ? (patch.vatAmount ?? null) : undefined,
            invoiceDate:
              'invoiceDate' in patch ? (patch.invoiceDate ?? null) : undefined,
            accountingMonth: patch.accountingMonth,
            addedAt: patch.addedAt,
            note: 'note' in patch ? (patch.note ?? null) : undefined,
          })
        );
        if (!res.ok) return res;
        setInvoices((prev) =>
          prev.map((inv) => (inv.id === id ? res.data.invoice : inv))
        );
        return res;
      } catch {
        const err = 'Không thể cập nhật hoá đơn do lỗi kết nối.';
        setNetworkError(err);
        return { ok: false, code: 'NETWORK', error: err };
      }
    },
    [authenticated, openGuestPrompt, handleActionOutcome]
  );

  const deleteInvoices = useCallback(
    async (ids: string[]): Promise<DataActionResult<{ deletedIds: string[] }>> => {
      if (!authenticated) {
        openGuestPrompt('Xoá hoá đơn');
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để xoá hoá đơn.',
        };
      }

      try {
        const res = handleActionOutcome(await deleteInvoicesAction(ids));
        if (!res.ok) return res;
        const idSet = new Set(res.data.deletedIds);
        setInvoices((prev) => prev.filter((inv) => !idSet.has(inv.id)));
        return res;
      } catch {
        const err = 'Không thể xoá hoá đơn do lỗi kết nối.';
        setNetworkError(err);
        return { ok: false, code: 'NETWORK', error: err };
      }
    },
    [authenticated, openGuestPrompt, handleActionOutcome]
  );

  const bulkChangeMonth = useCallback(
    async (
      ids: string[],
      targetMonth: string
    ): Promise<DataActionResult<{ updatedIds: string[]; targetMonth: string }>> => {
      if (!authenticated) {
        openGuestPrompt('Đổi kỳ hạch toán hàng loạt');
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để đổi kỳ hoá đơn.',
        };
      }

      try {
        const res = handleActionOutcome(await bulkChangeMonthAction(ids, targetMonth));
        if (!res.ok) return res;
        const idSet = new Set(res.data.updatedIds);
        const nowIso = new Date().toISOString();
        setInvoices((prev) =>
          prev.map((inv) =>
            idSet.has(inv.id)
              ? { ...inv, accountingMonth: res.data.targetMonth, updatedAt: nowIso }
              : inv
          )
        );
        return res;
      } catch {
        const err = 'Không thể đổi kỳ hoá đơn do lỗi kết nối.';
        setNetworkError(err);
        return { ok: false, code: 'NETWORK', error: err };
      }
    },
    [authenticated, openGuestPrompt, handleActionOutcome]
  );

  const updateSettings = useCallback(
    async (
      patch: Partial<AppSettings>
    ): Promise<DataActionResult<{ settings: AppSettings }>> => {
      if (!authenticated) {
        openGuestPrompt('Lưu quy tắc đối chiếu mặc định');
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để lưu cài đặt.',
        };
      }

      try {
        const res = handleActionOutcome(await updateSettingsAction(patch));
        if (!res.ok) return res;
        setSettings(res.data.settings);
        return res;
      } catch {
        const err = 'Không thể lưu cấu hình do lỗi kết nối.';
        setNetworkError(err);
        return { ok: false, code: 'NETWORK', error: err };
      }
    },
    [authenticated, openGuestPrompt, handleActionOutcome]
  );

  const saveReconciliationSnapshot = useCallback(
    async (
      snapshot: Omit<ReconciliationSummarySnapshot, 'id'> & { fileHash?: string }
    ): Promise<DataActionResult<{ reconciliationId: string }>> => {
      if (!authenticated) {
        openGuestPrompt('Lưu kết quả đối chiếu');
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để lưu kết quả đối chiếu.',
        };
      }

      const fileHash =
        snapshot.fileHash ||
        `legacy-${snapshot.accountingMonth}-${snapshot.excelFileName}-${snapshot.sheetName}`;

      try {
        const res = handleActionOutcome(
          await saveReconciliationSnapshotAction({
            accountingMonth: snapshot.accountingMonth,
            excelFileName: snapshot.excelFileName,
            fileHash,
            sheetName: snapshot.sheetName,
            selectedOwners: snapshot.selectedOwners,
            counts: snapshot.counts,
            myTotalAmount: snapshot.myTotalAmount,
            excelOwnerTotalAmount: snapshot.excelOwnerTotalAmount,
          })
        );
        if (!res.ok) return res;
        setReconciliationHistory(res.data.reconciliationHistory);
        setPlan(res.data.plan);
        return { ok: true, data: { reconciliationId: res.data.reconciliationId } };
      } catch {
        const err = 'Không thể lưu kết quả đối chiếu do lỗi kết nối.';
        setNetworkError(err);
        return { ok: false, code: 'NETWORK', error: err };
      }
    },
    [authenticated, openGuestPrompt, handleActionOutcome]
  );

  const importBackup = useCallback(
    async (
      payload: BackupPayload,
      mode: 'replace' | 'merge',
      selectedInvoiceIds?: Set<string>
    ): Promise<DataActionResult<{ addedCount: number; skippedDuplicates: number }>> => {
      if (!authenticated) {
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để khôi phục dữ liệu.',
        };
      }

      const toImport = selectedInvoiceIds
        ? payload.invoices.filter((i) => selectedInvoiceIds.has(i.id))
        : payload.invoices;

      if (mode === 'replace') {
        const clearRes = handleActionOutcome(
          await deleteAllBusinessDataAction({ confirmText: 'XOA' })
        );
        if (!clearRes.ok) return clearRes;
        setInvoices([]);
        setReconciliationHistory([]);
      }

      if (payload.settings) {
        const sRes = await updateSettingsAction(payload.settings);
        if (sRes.ok) setSettings(sRes.data.settings);
      }

      if (toImport.length === 0) {
        return { ok: true, data: { addedCount: 0, skippedDuplicates: 0 } };
      }

      return addInvoices(
        toImport.map((inv) => ({
          invoiceNumber: inv.invoiceNumber,
          invoiceSymbol: inv.invoiceSymbol,
          sellerTaxCode: inv.sellerTaxCode,
          buyerName: inv.buyerName,
          buyerTaxCode: inv.buyerTaxCode,
          totalAmount: inv.totalAmount,
          preTaxAmount: inv.preTaxAmount,
          vatAmount: inv.vatAmount,
          invoiceDate: inv.invoiceDate,
          accountingMonth: inv.accountingMonth,
          addedAt: inv.addedAt,
          sourceFileName: inv.sourceFileName || 'Khôi phục Excel',
          sourcePages: inv.sourcePages,
          note: inv.note,
          isManual: inv.isManual ?? false,
        }))
      );
    },
    [authenticated, addInvoices, handleActionOutcome]
  );

  const resetAllData = useCallback(
    async (confirmText: string): Promise<DataActionResult<{ deleted: true }>> => {
      if (!authenticated) {
        openGuestPrompt('Xoá dữ liệu hoá đơn');
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Vui lòng đăng nhập để xoá dữ liệu.',
        };
      }

      try {
        const res = handleActionOutcome(
          await deleteAllBusinessDataAction({ confirmText })
        );
        if (!res.ok) return res;
        setInvoices([]);
        setReconciliationHistory([]);
        setSelectedMonth(getCurrentAccountingMonth());
        return res;
      } catch {
        const err = 'Không thể xoá dữ liệu do lỗi kết nối.';
        setNetworkError(err);
        return { ok: false, code: 'NETWORK', error: err };
      }
    },
    [authenticated, openGuestPrompt, handleActionOutcome]
  );

  const triggerServerBackupDownload = useCallback(async () => {
    if (!authenticated) {
      openGuestPrompt('Xuất file sao lưu Excel (.xlsx)');
      return;
    }
    const exportedAt = downloadBackupExcel({
      invoices,
      settings,
      reconciliationHistory,
    });
    const res = await recordBackupTimestampAction();
    if (res.ok) {
      setAccount((prev) =>
        prev ? { ...prev, lastBackupAt: res.data.lastBackupAt } : prev
      );
    } else {
      setAccount((prev) => (prev ? { ...prev, lastBackupAt: exportedAt } : prev));
    }
  }, [authenticated, openGuestPrompt, invoices, settings, reconciliationHistory]);

  const acceptLatestTerms = useCallback(async () => {
    const res = handleActionOutcome(await acceptLatestTermsAction());
    if (res.ok) {
      setAccount((prev) =>
        prev
          ? {
              ...prev,
              termsVersion: res.data.termsVersion,
              consentedAt: res.data.consentedAt,
              needsTermsReconsent: false,
            }
          : prev
      );
    }
    return res;
  }, [handleActionOutcome]);

  const setRecoveryEmailState = useCallback(
    (next: { masked: string; verified: boolean } | null) => {
      setAccount((prev) => (prev ? { ...prev, recoveryEmail: next } : prev));
    },
    []
  );

  const syncReconciliationState = useCallback(
    (nextHistory: ReconciliationSummarySnapshot[], nextPlan: PlanSnapshot) => {
      setReconciliationHistory(nextHistory);
      setPlan(nextPlan);
    },
    []
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      hydrated: true,
      authenticated,
      account,
      plan,
      runtimeConfig,
      invoices,
      settings,
      reconciliationHistory,
      paymentOrders,
      selectedMonth,
      setSelectedMonth,
      availableMonths,
      isRefreshing,
      networkError,
      sessionExpired,
      clearNetworkError: () => setNetworkError(null),
      refreshData,
      addInvoices,
      updateInvoice,
      deleteInvoices,
      bulkChangeMonth,
      updateSettings,
      saveReconciliationSnapshot,
      importBackup,
      resetAllData,
      triggerServerBackupDownload,
      acceptLatestTerms,
      setRecoveryEmailState,
      syncReconciliationState,
      guestPrompt,
      openGuestPrompt,
      closeGuestPrompt,
    }),
    [
      authenticated,
      account,
      plan,
      runtimeConfig,
      invoices,
      settings,
      reconciliationHistory,
      paymentOrders,
      selectedMonth,
      availableMonths,
      isRefreshing,
      networkError,
      sessionExpired,
      refreshData,
      addInvoices,
      updateInvoice,
      deleteInvoices,
      bulkChangeMonth,
      updateSettings,
      saveReconciliationSnapshot,
      importBackup,
      resetAllData,
      triggerServerBackupDownload,
      acceptLatestTerms,
      setRecoveryEmailState,
      syncReconciliationState,
      guestPrompt,
      openGuestPrompt,
      closeGuestPrompt,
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
