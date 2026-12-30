'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  FileSearch2,
  FileSpreadsheet,
  GitCompareArrows,
  History,
  List,
  Loader2,
  Lock,
  Pencil,
  Table2,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { AmountCompareMode } from '@/types/invoice';
import type {
  ExcelColumnMapping,
  ParsedSheetData,
  ReconciliationResult,
} from '@/types/reconciliation';
import {
  checkSheetPeriodMismatch,
  extractSheetData,
  findMissingInvoicesInOtherSheets,
  readExcelWorkbook,
  type CrossSheetSearchResult,
  type LoadedWorkbook,
} from '@/lib/excel/reader';
import { prepareExcelRowsPayload } from '@/lib/excel/compress-rows';
import { exportReconciliationToExcel } from '@/lib/excel/exporter';
import {
  checkExistingReconciliationAction,
  loadSavedReconciliationAction,
  runServerReconciliationAction,
} from '@/lib/data/reconciliations';
import { ExcelUploadCard } from '@/components/reconcile/ExcelUploadCard';
import { SheetSelectModal } from '@/components/reconcile/SheetSelectModal';
import { ColumnMappingPanel } from '@/components/reconcile/ColumnMappingPanel';
import {
  ReconciliationStats,
  type StatusFilter,
} from '@/components/reconcile/ReconciliationStats';
import { ReconciliationRibbon } from '@/components/reconcile/ReconciliationRibbon';
import { ReconciliationTable } from '@/components/reconcile/ReconciliationTable';
import { ExcelSheetViewer } from '@/components/reconcile/ExcelSheetViewer';
import { LockedFeaturePreview } from '@/components/reconcile/LockedFeaturePreview';
import { AccountantMessagePreviewModal } from '@/components/reconcile/AccountantMessagePreviewModal';
import {
  UpgradeModal,
  type UpgradeReason,
} from '@/components/billing/UpgradeModal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/layout/PageHeader';
import { GuestPreviewOverlay } from '@/components/preview/GuestPreviewOverlay';
import {
  formatAccountingMonth,
  formatDateTimeDisplay,
  getCurrentAccountingMonth,
  normalizeVietnamese,
} from '@/lib/utils/format';

type ViewMode = 'ribbon' | 'table' | 'excel';
type ReconcileStep = 1 | 2 | 3;

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * 2 vạch lượt đối chiếu cho gói Free: khi dùng 1 lượt mới, vạch lượt bị gạch bỏ trong 350ms (mục 9).
 */
function ReconcileQuotaTicks({
  used,
  limit,
  justConsumed,
}: {
  used: number;
  limit: number;
  justConsumed: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const slots = Array.from({ length: limit }, (_, idx) => idx);

  return (
    <div
      className="inline-flex items-center gap-1.5"
      aria-label={`Đã dùng ${used} trên ${limit} lượt đối chiếu miễn phí`}
    >
      {slots.map((idx) => {
        const isUsed = idx < used;
        const animateStrike = justConsumed && idx === used - 1 && !prefersReduced;
        return (
          <span
            key={idx}
            className="relative inline-flex items-center justify-center w-6 h-6 rounded-[6px] border border-line-strong bg-surface font-mono text-[11px] font-semibold text-ink"
          >
            {idx + 1}
            {isUsed && (
              <svg
                viewBox="0 0 24 24"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <motion.path
                  d="M4 20 L20 4"
                  stroke="#B5341F"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  initial={animateStrike ? { pathLength: 0 } : { pathLength: 1 }}
                  animate={{ pathLength: 1 }}
                  transition={
                    animateStrike
                      ? { duration: 0.35, ease: LEDGER_EASE }
                      : { duration: 0 }
                  }
                />
              </svg>
            )}
          </span>
        );
      })}
    </div>
  );
}

export default function ReconcilePage() {
  const prefersReduced = useReducedMotion();
  const {
    hydrated,
    authenticated,
    plan,
    runtimeConfig,
    invoices,
    settings,
    reconciliationHistory,
    selectedMonth,
    setSelectedMonth,
    updateSettings,
    syncReconciliationState,
    openGuestPrompt,
  } = useAppData();

  const activeMonth = useMemo(() => {
    if (selectedMonth !== 'ALL') return selectedMonth;
    const latest = [...invoices].map((i) => i.accountingMonth).sort().pop();
    return latest || getCurrentAccountingMonth();
  }, [selectedMonth, invoices]);

  useEffect(() => {
    if (hydrated && selectedMonth === 'ALL') {
      setSelectedMonth(activeMonth);
    }
  }, [hydrated, selectedMonth, activeMonth, setSelectedMonth]);

  const monthInvoices = useMemo(
    () => invoices.filter((inv) => inv.accountingMonth === activeMonth),
    [invoices, activeMonth]
  );

  const [workbookState, setWorkbookState] = useState<LoadedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string | null>(null);
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [mappingOverride, setMappingOverride] = useState<Partial<ExcelColumnMapping>>({});
  const [selectedOwners, setSelectedOwners] = useState<string[]>([]);
  const [compareMode, setCompareMode] = useState<AmountCompareMode>(settings.amountCompareMode);
  const [checkAmountMismatch, setCheckAmountMismatch] = useState<boolean>(
    settings.checkAmountMismatch
  );
  const [activeFilter, setActiveFilter] = useState<StatusFilter>('ALL');
  const [viewMode, setViewMode] = useState<ViewMode>('ribbon');
  const [messageModalOpen, setMessageModalOpen] = useState(false);

  // Kết quả từ máy chủ (hoặc xem lại từ lịch sử)
  const [serverResult, setServerResult] = useState<ReconciliationResult | null>(null);
  const [activeResultMeta, setActiveResultMeta] = useState<{
    reconciliationId: string;
    fileName: string;
    savedAt: string;
    fromHistory: boolean;
  } | null>(null);

  // Kiểm tra trước xem tổ hợp (kỳ, fileHash, sheet) đã tồn tại chưa
  const [comboAlreadyExists, setComboAlreadyExists] = useState<boolean | null>(null);
  const [justConsumedCredit, setJustConsumedCredit] = useState(false);

  // Trạng thái bước & tải
  const [activeStep, setActiveStep] = useState<ReconcileStep>(1);
  const [highlightOwnerPicker, setHighlightOwnerPicker] = useState(false);
  const ownerSectionRef = useRef<HTMLDivElement | null>(null);

  const [isLoadingExcel, setIsLoadingExcel] = useState(false);
  const [isRunningServer, setIsRunningServer] = useState(false);
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [crossSheetResult, setCrossSheetResult] = useState<CrossSheetSearchResult | null>(null);
  const [isSearchingOtherSheets, setIsSearchingOtherSheets] = useState(false);

  // Modal nâng cấp Pro + animation ổ khoá lắc ±8° trong 300ms
  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    reason: UpgradeReason;
  }>({ open: false, reason: 'quota_reconciliations' });
  const [lockShakeTab, setLockShakeTab] = useState<{
    tab: 'table' | 'excel' | null;
    key: number;
  }>({ tab: null, key: 0 });

  useEffect(() => {
    if (!hydrated) return;
    setCompareMode(settings.amountCompareMode);
    setCheckAmountMismatch(settings.checkAmountMismatch);
  }, [hydrated, settings.amountCompareMode, settings.checkAmountMismatch]);

  const periodCheck = useMemo(() => {
    if (!workbookState) {
      return { isMismatch: false, sheetMonth: null, suggestedSheet: null };
    }
    return checkSheetPeriodMismatch(activeMonth, selectedSheet, workbookState.sheetNames);
  }, [workbookState, activeMonth, selectedSheet]);

  const parsedSheet: ParsedSheetData | null = useMemo(() => {
    if (!workbookState || !selectedSheet) return null;
    try {
      return extractSheetData(
        workbookState.workbook,
        selectedSheet,
        mappingOverride,
        settings.preferredOwnerColumn
      );
    } catch {
      return null;
    }
  }, [workbookState, selectedSheet, mappingOverride, settings.preferredOwnerColumn]);

  // Pre-select tên KD từ Cài đặt khi đổi sheet, nhưng luôn dừng ở Bước 2 để người dùng xác nhận trước khi tốn lượt máy chủ
  useEffect(() => {
    if (!parsedSheet) {
      setActiveStep(1);
      setComboAlreadyExists(null);
      return;
    }

    const candidates =
      selectedOwners.length > 0 ? selectedOwners : settings.defaultOwnerNames;
    if (candidates.length > 0) {
      const normCandidates = new Set(candidates.map(normalizeVietnamese));
      const matched = parsedSheet.uniqueOwners.filter((o) =>
        normCandidates.has(normalizeVietnamese(o))
      );
      if (matched.length > 0) {
        setSelectedOwners(matched);
      } else {
        setSelectedOwners([]);
      }
    } else {
      setSelectedOwners([]);
    }

    setActiveStep(2);
    setServerResult(null);
    setActiveResultMeta(null);
  }, [parsedSheet?.sheetName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hỏi máy chủ xem tổ hợp (activeMonth, fileHash, selectedSheet) đã từng chạy chưa (để báo rõ có tốn lượt không)
  useEffect(() => {
    if (!authenticated || !workbookState || !selectedSheet) {
      setComboAlreadyExists(null);
      return;
    }
    let cancelled = false;
    void checkExistingReconciliationAction({
      accountingMonth: activeMonth,
      fileHash: workbookState.fileHash,
      sheetName: selectedSheet,
    }).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setComboAlreadyExists(res.data.exists);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authenticated, workbookState, selectedSheet, activeMonth]);

  const remainingReconciliations =
    plan.isPro || plan.reconciliationsLimit === null
      ? null
      : plan.freeGranted
        ? Math.max(0, plan.reconciliationsLimit - plan.reconciliationsUsed)
        : 0;

  const handleFileSelected = async (file: File) => {
    if (!authenticated) {
      openGuestPrompt('Nạp file Excel kế toán để đối chiếu');
      return;
    }
    setError(null);
    setIsLoadingExcel(true);
    try {
      const loaded = await readExcelWorkbook(file);
      if (loaded.sheetNames.length === 0) {
        setError('File Excel không chứa sheet nào.');
        return;
      }
      setWorkbookState(loaded);
      setSelectedSheet(null);
      setMappingOverride({});
      setSelectedOwners([]);
      setActiveFilter('ALL');
      setServerResult(null);
      setActiveResultMeta(null);
      setCrossSheetResult(null);
      setActiveStep(1);
      setSheetModalOpen(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Không thể đọc file Excel: ${err.message}`
          : 'File Excel bị lỗi hoặc không đúng định dạng.'
      );
    } finally {
      setIsLoadingExcel(false);
    }
  };

  const handleSelectSheet = (sheetName: string) => {
    setSelectedSheet(sheetName);
    setMappingOverride({});
    setActiveFilter('ALL');
    setCrossSheetResult(null);
    setServerResult(null);
    setActiveResultMeta(null);
  };

  const handleRunServerReconciliation = useCallback(async () => {
    if (!workbookState || !parsedSheet || !selectedSheet) return;
    setError(null);

    if (!authenticated) {
      setError('Vui lòng đăng nhập để chạy đối chiếu trên máy chủ.');
      return;
    }

    // Nếu là tổ hợp mới mà Free đã hết lượt -> mở modal nâng cấp ngay (máy chủ cũng kiểm tra cứng!)
    if (!plan.isPro && comboAlreadyExists === false) {
      if (!plan.freeGranted) {
        setUpgradeModal({ open: true, reason: 'quota_device' });
        return;
      }
      if (remainingReconciliations !== null && remainingReconciliations <= 0) {
        setUpgradeModal({ open: true, reason: 'quota_reconciliations' });
        return;
      }
    }

    setIsRunningServer(true);
    setJustConsumedCredit(false);
    try {
      const rowsPayload = await prepareExcelRowsPayload(parsedSheet.rows);
      const res = await runServerReconciliationAction({
        accountingMonth: activeMonth,
        fileName: workbookState.fileName,
        fileHash: workbookState.fileHash,
        sheetName: selectedSheet,
        hasOwnerColumn: parsedSheet.mapping.ownerCol !== null,
        selectedOwners,
        compareMode,
        checkAmountMismatch,
        amountTolerance: settings.amountTolerance,
        ...rowsPayload,
      });

      if (!res.ok) {
        if (res.code === 'QUOTA_RECONCILIATIONS') {
          setUpgradeModal({ open: true, reason: 'quota_reconciliations' });
          return;
        }
        if (res.code === 'QUOTA_DEVICE') {
          setUpgradeModal({ open: true, reason: 'quota_device' });
          return;
        }
        setError(res.error);
        return;
      }

      setServerResult(res.data.result);
      setActiveResultMeta({
        reconciliationId: res.data.reconciliationId,
        fileName: workbookState.fileName,
        savedAt: new Date().toISOString(),
        fromHistory: false,
      });
      setComboAlreadyExists(true);
      syncReconciliationState(res.data.reconciliationHistory, res.data.plan);

      if (res.data.usedNewCredit) {
        setJustConsumedCredit(true);
      }

      setViewMode('ribbon');
      setActiveStep(3);
    } catch {
      setError('Lỗi mạng khi gửi dữ liệu đối chiếu. Không trừ lượt — vui lòng thử lại.');
    } finally {
      setIsRunningServer(false);
    }
  }, [
    workbookState,
    parsedSheet,
    selectedSheet,
    authenticated,
    plan.isPro,
    plan.freeGranted,
    comboAlreadyExists,
    remainingReconciliations,
    activeMonth,
    selectedOwners,
    compareMode,
    checkAmountMismatch,
    settings.amountTolerance,
    syncReconciliationState,
  ]);

  const handleOpenSavedHistory = async (recId: string) => {
    setError(null);
    setLoadingHistoryId(recId);
    try {
      const res = await loadSavedReconciliationAction(recId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setServerResult(res.data.result);
      setActiveResultMeta({
        reconciliationId: res.data.reconciliationId,
        fileName: res.data.fileName,
        savedAt: res.data.checkedAt,
        fromHistory: true,
      });
      setSelectedMonth(res.data.result.accountingMonth);
      setSelectedOwners(res.data.result.selectedOwners);
      setCompareMode(res.data.result.compareMode);
      setActiveFilter('ALL');
      setViewMode('ribbon');
      setActiveStep(3);
    } finally {
      setLoadingHistoryId(null);
    }
  };

  // Tìm hoá đơn thiếu ở sheet khác — kiểm tra quyền features.search_sheets
  const handleSearchMissingInOtherSheets = () => {
    if (!plan.features.search_sheets) {
      setUpgradeModal({ open: true, reason: 'locked_cross_sheet' });
      return;
    }
    if (!workbookState || !selectedSheet || !serverResult) return;
    const missingNos = serverResult.items
      .filter((i) => i.status === 'missing_in_excel')
      .map((i) => i.normalizedInvoiceNo)
      .filter(Boolean);
    if (missingNos.length === 0) return;

    setIsSearchingOtherSheets(true);
    setTimeout(() => {
      const res = findMissingInvoicesInOtherSheets(
        workbookState.workbook,
        workbookState.sheetNames,
        selectedSheet,
        missingNos,
        settings.preferredOwnerColumn
      );
      setCrossSheetResult(res);
      setIsSearchingOtherSheets(false);
      if (viewMode === 'excel') setViewMode('ribbon');
    }, 10);
  };

  const handleSelectViewMode = (mode: ViewMode) => {
    if (
      (mode === 'table' && !plan.features.view_table) ||
      (mode === 'excel' && !plan.features.raw_sheet)
    ) {
      setLockShakeTab((prev) => ({ tab: mode, key: prev.key + 1 }));
    }
    setViewMode(mode);
  };

  const handleJumpToSelectOwner = () => {
    if (!parsedSheet) {
      setActiveStep(1);
      return;
    }
    setActiveStep(2);
    setHighlightOwnerPicker(true);
    setTimeout(() => {
      ownerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    setTimeout(() => setHighlightOwnerPicker(false), 2600);
  };

  if (!hydrated) {
    return (
      <div className="space-y-6">
        <div className="h-14 rounded-[12px] bg-surface-subtle animate-pulse" />
        <div className="h-72 rounded-[12px] border border-line bg-surface animate-pulse" />
      </div>
    );
  }

  const displayedStep: ReconcileStep =
    activeStep === 3 && serverResult ? 3 : !parsedSheet ? 1 : activeStep;
  const hasOwnerCol = parsedSheet ? parsedSheet.mapping.ownerCol !== null : true;
  const reconcileRunKey = `${activeResultMeta?.reconciliationId || ''}::${activeResultMeta?.savedAt || ''}`;

  // Thông báo xác nhận lượt trước khi chạy ở Bước 2 (đúng bảng mục 5)
  const quotaConfirmNotice =
    authenticated && !plan.isPro ? (
      <div
        className={
          comboAlreadyExists
            ? 'p-3 rounded-[10px] border border-ledger-border bg-ledger-soft/60 flex flex-wrap items-center justify-between gap-3 text-[13px]'
            : 'p-3 rounded-[10px] border border-amber-border bg-amber-soft/75 flex flex-wrap items-center justify-between gap-3 text-[13px]'
        }
      >
        <div className="flex items-center gap-2.5 text-ink">
          {comboAlreadyExists ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-ledger shrink-0" strokeWidth={2} />
              <span>
                Tổ hợp kỳ + file + sheet này đã đối chiếu trước đó — chạy lại hoặc đổi tên
                KD/VAT <strong>không tốn thêm lượt</strong>.
              </span>
            </>
          ) : !plan.freeGranted ? (
            <>
              <AlertTriangle className="w-4 h-4 text-amber shrink-0" strokeWidth={2} />
              <span>
                Thiết bị này đã hết {runtimeConfig.settings.maxFreeAccountsPerDevice} suất miễn phí.
                Nâng cấp Pro để đối chiếu không giới hạn.
              </span>
            </>
          ) : remainingReconciliations === 0 ? (
            <>
              <AlertTriangle className="w-4 h-4 text-amber shrink-0" strokeWidth={2} />
              <span>
                Bạn đã dùng hết{' '}
                <strong className="font-mono">
                  {plan.reconciliationsUsed}/{plan.reconciliationsLimit ?? '∞'}
                </strong>{' '}
                lượt đối chiếu miễn phí (tổ hợp mới cần gói Pro).
              </span>
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4 text-amber shrink-0" strokeWidth={2} />
              <span>
                <strong>
                  Lượt này sẽ dùng 1 trong {plan.reconciliationsLimit ?? '∞'} lượt miễn phí
                </strong>{' '}
                (hiện còn{' '}
                <span className="font-mono font-semibold text-amber">
                  {remainingReconciliations ?? '∞'}/{plan.reconciliationsLimit ?? '∞'}
                </span>{' '}
                lượt). Đổi tên KD hay Trước/Sau VAT trên cùng file &amp; sheet sau đó không
                tính thêm.
              </span>
            </>
          )}
        </div>
        <ReconcileQuotaTicks
          used={plan.reconciliationsUsed}
          limit={plan.reconciliationsLimit ?? 0}
          justConsumed={justConsumedCredit}
        />
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Đối chiếu ${formatAccountingMonth(activeMonth)}`}
        description={`So khớp ${monthInvoices.length} hoá đơn PDF trong kỳ với file tổng hợp Excel trên máy chủ.`}
        allowAllMonths={false}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {authenticated && !plan.isPro && plan.reconciliationsLimit !== null && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border border-line bg-surface text-[12px]">
                <span className="text-muted">Lượt Free:</span>
                <ReconcileQuotaTicks
                  used={plan.reconciliationsUsed}
                  limit={plan.reconciliationsLimit}
                  justConsumed={justConsumedCredit}
                />
              </div>
            )}
            <ol
              className="flex flex-wrap items-center gap-1.5 text-[13px]"
              aria-label="Tiến trình đối chiếu 3 bước"
            >
              {[
                { num: 1 as ReconcileStep, label: 'Nạp Excel' },
                { num: 2 as ReconcileStep, label: 'Chọn tên KD' },
                { num: 3 as ReconcileStep, label: 'Xem sai lệch' },
              ].map((step, i) => {
                const isActive = displayedStep === step.num;
                const done =
                  (step.num === 1 && Boolean(parsedSheet) && displayedStep > 1) ||
                  (step.num === 2 && Boolean(serverResult) && displayedStep > 2);
                const canClick =
                  step.num === 1 ||
                  (step.num === 2 && Boolean(parsedSheet)) ||
                  (step.num === 3 && Boolean(serverResult));

                return (
                  <li key={step.num} className="flex items-center gap-1.5">
                    {i > 0 && <span className="w-3 h-px bg-line-strong" aria-hidden="true" />}
                    <button
                      type="button"
                      disabled={!canClick}
                      aria-current={isActive ? 'step' : undefined}
                      onClick={() => canClick && setActiveStep(step.num)}
                      className={
                        isActive
                          ? 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-ledger-solid text-[#FFFDF8] font-semibold cursor-pointer'
                          : done
                            ? 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-ledger-soft text-ledger font-medium border border-ledger-border hover:bg-ledger-soft/80 cursor-pointer transition-colors'
                            : canClick
                              ? 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface text-muted border border-line hover:border-ink cursor-pointer transition-colors'
                              : 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface text-muted/60 border border-line cursor-not-allowed'
                      }
                    >
                      <span className="font-mono text-[12px]">
                        {done ? <Check className="w-3.5 h-3.5" strokeWidth={2.5} /> : step.num}
                      </span>
                      <span>{step.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        }
      />

      {/* Cảnh báo lệch kỳ sheet */}
      {workbookState && selectedSheet && periodCheck.isMismatch && (
        <div
          role="alert"
          className="p-4 rounded-[12px] border border-amber-border bg-amber-soft flex flex-wrap items-center justify-between gap-3 text-[13px] text-amber"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber mt-0.5" strokeWidth={2} />
            <div className="space-y-0.5">
              <div className="font-semibold text-ink">
                Kỳ đang chọn và Sheet Excel đang lệch nhau
              </div>
              <p className="leading-relaxed text-ink/90">
                Bạn đang xem kỳ <strong>{formatAccountingMonth(activeMonth)}</strong> nhưng lại đối
                chiếu với sheet <strong className="font-mono">{selectedSheet}</strong>
                {periodCheck.sheetMonth
                  ? ` (${formatAccountingMonth(periodCheck.sheetMonth)})`
                  : ''}
                .
                {periodCheck.suggestedSheet ? (
                  <>
                    {' '}
                    Sheet gợi ý cho kỳ này là{' '}
                    <strong className="font-mono">{periodCheck.suggestedSheet}</strong>.
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {periodCheck.suggestedSheet && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleSelectSheet(periodCheck.suggestedSheet!)}
              >
                Chuyển sang sheet {periodCheck.suggestedSheet}
              </Button>
            )}
            {periodCheck.sheetMonth && periodCheck.sheetMonth !== activeMonth && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedMonth(periodCheck.sheetMonth!)}
              >
                Đổi kỳ sang {formatAccountingMonth(periodCheck.sheetMonth)}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setSheetModalOpen(true)}>
              Chọn sheet khác
            </Button>
          </div>
        </div>
      )}

      {monthInvoices.length === 0 && (
        <div className="p-4 rounded-[12px] border border-amber-border bg-amber-soft flex flex-wrap items-center justify-between gap-3 text-[13px] text-amber">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.85} />
            <span className="text-ink">
              Bạn chưa có hoá đơn nào trong{' '}
              <strong>{formatAccountingMonth(activeMonth)}</strong>. Hãy tải PDF hoá đơn trước hoặc
              chọn đúng tháng ở góc trên.
            </span>
          </div>
          <Link href="/app/invoices?upload=1">
            <Button variant="secondary" size="sm">
              Đi tới Quản lý hoá đơn
            </Button>
          </Link>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-[12px] border border-stamp-border bg-stamp-soft flex items-center justify-between gap-3 text-[13px] text-stamp">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Bước 1 */}
      {!authenticated ? (
        <div className="space-y-5">
          <ExcelUploadCard
            accountingMonth={activeMonth}
            myInvoiceCount={monthInvoices.length}
            fileName={null}
            sheetCount={0}
            selectedSheet={null}
            isLoading={false}
            onFileSelected={handleFileSelected}
            onOpenSheetModal={() => openGuestPrompt('Chọn sheet Excel để đối chiếu')}
          />
          <GuestPreviewOverlay />
        </div>
      ) : displayedStep === 1 ? (
        <ExcelUploadCard
          accountingMonth={activeMonth}
          myInvoiceCount={monthInvoices.length}
          fileName={workbookState?.fileName || null}
          sheetCount={workbookState?.sheetNames.length || 0}
          selectedSheet={selectedSheet}
          isLoading={isLoadingExcel}
          onFileSelected={handleFileSelected}
          onOpenSheetModal={() => setSheetModalOpen(true)}
        />
      ) : (
        <div className="px-4 py-3 rounded-[12px] border border-line bg-surface flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <button
            type="button"
            onClick={() => setActiveStep(1)}
            className="flex flex-wrap items-center gap-2.5 min-w-0 text-left cursor-pointer group"
          >
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-ledger-soft text-ledger shrink-0">
              <Check className="w-3 h-3" strokeWidth={2.5} />
            </span>
            <span className="font-semibold text-ink">Bước 1:</span>
            <span
              className="text-muted group-hover:text-ink truncate max-w-[260px] transition-colors"
              title={activeResultMeta?.fileName || workbookState?.fileName}
            >
              {activeResultMeta?.fileName || workbookState?.fileName}
            </span>
            <span className="text-line-strong">·</span>
            <span className="text-muted">
              Sheet{' '}
              <strong className="font-mono text-ledger">
                {serverResult?.sheetName || selectedSheet}
              </strong>
            </span>
            {activeResultMeta?.fromHistory && (
              <Badge tone="neutral">Đang xem lại từ lịch sử</Badge>
            )}
          </button>
          <div className="flex items-center gap-2 shrink-0">
            {workbookState && (
              <Button variant="secondary" size="sm" onClick={() => setSheetModalOpen(true)}>
                Đổi sheet
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setActiveStep(1)}>
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
              Nạp file mới
            </Button>
          </div>
        </div>
      )}

      {workbookState && (
        <SheetSelectModal
          open={sheetModalOpen}
          onClose={() => setSheetModalOpen(false)}
          fileName={workbookState.fileName}
          accountingMonth={activeMonth}
          sheetNames={workbookState.sheetNames}
          selectedSheet={selectedSheet}
          suggestedSheet={periodCheck.suggestedSheet}
          onSelectSheet={handleSelectSheet}
        />
      )}

      {/* Bước 2: Chọn tên KD & Xác nhận chạy đối chiếu trên máy chủ */}
      {parsedSheet && displayedStep === 2 && (
        <div ref={ownerSectionRef}>
          <ColumnMappingPanel
            sheetData={parsedSheet}
            selectedOwners={selectedOwners}
            defaultOwners={settings.defaultOwnerNames}
            onChangeSelectedOwners={setSelectedOwners}
            onSaveDefaultOwners={(owners) => void updateSettings({ defaultOwnerNames: owners })}
            onChangeMapping={(patch) =>
              setMappingOverride((prev) => ({ ...prev, ...patch }))
            }
            compareMode={compareMode}
            onChangeCompareMode={setCompareMode}
            checkAmountMismatch={checkAmountMismatch}
            onToggleCheckAmount={setCheckAmountMismatch}
            showProceedActions
            proceedNotice={quotaConfirmNotice}
            isRunning={isRunningServer}
            proceedLabel={
              !plan.isPro && comboAlreadyExists === false
                ? 'Xác nhận dùng 1 lượt & đối chiếu'
                : 'Chạy đối chiếu trên máy chủ'
            }
            onProceedToResults={() => void handleRunServerReconciliation()}
            highlightOwnerPicker={highlightOwnerPicker}
          />
        </div>
      )}

      {displayedStep === 3 && serverResult && (
        <div className="px-4 py-3 rounded-[12px] border border-line bg-surface flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <button
            type="button"
            onClick={handleJumpToSelectOwner}
            className="flex flex-wrap items-center gap-2.5 min-w-0 text-left cursor-pointer group"
          >
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-ledger-soft text-ledger shrink-0">
              <Check className="w-3 h-3" strokeWidth={2.5} />
            </span>
            <span className="font-semibold text-ink">Bước 2:</span>
            {serverResult.selectedOwners.length > 0 ? (
              <span className="text-muted group-hover:text-ink transition-colors">
                Tên KD:{' '}
                <strong className="text-ink">{serverResult.selectedOwners.join(', ')}</strong>
              </span>
            ) : (
              <span className="text-muted">Chưa lọc theo tên KD</span>
            )}
            <span className="text-line-strong">·</span>
            <span className="text-muted">
              {serverResult.compareMode === 'after_vat' ? 'So khớp Sau VAT' : 'So khớp Trước VAT'}
            </span>
          </button>
          {parsedSheet && (
            <Button variant="secondary" size="sm" onClick={handleJumpToSelectOwner}>
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
              Đổi tên KD / VAT (miễn phí)
            </Button>
          )}
        </div>
      )}

      {/* Bước 3: Kết quả từ máy chủ */}
      {displayedStep === 3 && serverResult && (
        <div className="space-y-5">
          <ReconciliationStats
            result={serverResult}
            activeFilter={activeFilter}
            onSelectFilter={setActiveFilter}
            hasOwnerColumn={hasOwnerCol}
            onRequestSelectOwner={handleJumpToSelectOwner}
            runKey={reconcileRunKey}
          />

          {/* Tìm hoá đơn thiếu ở sheet khác (khoá cho Free, mở cho Pro) */}
          {serverResult.counts.missingInExcel > 0 &&
            workbookState &&
            workbookState.sheetNames.length > 1 && (
              <div className="rounded-[12px] border border-rust-border bg-rust-soft/55 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div className="flex items-center gap-2.5 text-ink min-w-0">
                  <FileSearch2 className="w-4 h-4 text-rust shrink-0" strokeWidth={1.9} />
                  <span>
                    Có{' '}
                    <strong className="font-mono text-rust">
                      {serverResult.counts.missingInExcel} hoá đơn thiếu
                    </strong>{' '}
                    trên sheet <strong className="font-mono">{serverResult.sheetName}</strong>.
                    {crossSheetResult ? (
                      <>
                        {' '}
                        Đã quét{' '}
                        <strong className="font-mono">
                          {crossSheetResult.searchedSheetsCount}
                        </strong>{' '}
                        sheet khác:{' '}
                        <strong className="font-mono text-blue">
                          tìm thấy {Object.keys(crossSheetResult.matchesByInvoiceNo).length} HĐ
                        </strong>{' '}
                        ở tháng khác.
                      </>
                    ) : (
                      ' Quét các sheet tháng khác để biết kế toán ghi trễ hay bỏ sót.'
                    )}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isSearchingOtherSheets}
                  onClick={handleSearchMissingInOtherSheets}
                >
                  {!plan.isPro ? (
                    <Lock className="w-3.5 h-3.5 text-amber" strokeWidth={2} />
                  ) : (
                    <FileSearch2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                  )}
                  {isSearchingOtherSheets
                    ? 'Đang quét các sheet...'
                    : !plan.isPro
                      ? `Tìm ở ${workbookState.sheetNames.length - 1} sheet khác (Pro)`
                      : crossSheetResult
                        ? 'Quét lại các sheet khác'
                        : `Tìm ở ${workbookState.sheetNames.length - 1} sheet khác`}
                </Button>
              </div>
            )}

          {/* Bộ chuyển đổi chế độ xem: Dải đối chiếu mở; Bảng & Sheet gốc khoá cho Free */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
            <div
              className="flex flex-wrap items-center gap-1 -mb-px"
              role="tablist"
              aria-label="Chế độ xem kết quả"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'ribbon'}
                onClick={() => handleSelectViewMode('ribbon')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'ribbon'
                    ? 'border-ledger text-ledger'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <GitCompareArrows className="w-4 h-4" strokeWidth={1.9} />
                Dải đối chiếu ({serverResult.items.length})
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'table'}
                onClick={() => handleSelectViewMode('table')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'border-ledger text-ledger'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <List className="w-4 h-4" strokeWidth={1.9} />
                <span>Dạng bảng</span>
                {!plan.isPro && (
                  <motion.span
                    key={`lock-table-${lockShakeTab.tab === 'table' ? lockShakeTab.key : 0}`}
                    animate={
                      lockShakeTab.tab === 'table' && !prefersReduced
                        ? { rotate: [0, -8, 8, -8, 8, 0] }
                        : { rotate: 0 }
                    }
                    transition={{ duration: 0.3, ease: LEDGER_EASE }}
                    className="inline-flex text-amber"
                    title="Tính năng gói Pro"
                  >
                    <Lock className="w-3.5 h-3.5" strokeWidth={2.1} />
                  </motion.span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'excel'}
                onClick={() => handleSelectViewMode('excel')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'excel'
                    ? 'border-ledger text-ledger'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <Table2 className="w-4 h-4" strokeWidth={1.9} />
                <span>
                  Sheet gốc{parsedSheet ? ` (${parsedSheet.rows.length})` : ''}
                </span>
                {!plan.isPro && (
                  <motion.span
                    key={`lock-excel-${lockShakeTab.tab === 'excel' ? lockShakeTab.key : 0}`}
                    animate={
                      lockShakeTab.tab === 'excel' && !prefersReduced
                        ? { rotate: [0, -8, 8, -8, 8, 0] }
                        : { rotate: 0 }
                    }
                    transition={{ duration: 0.3, ease: LEDGER_EASE }}
                    className="inline-flex text-amber"
                    title="Tính năng gói Pro"
                  >
                    <Lock className="w-3.5 h-3.5" strokeWidth={2.1} />
                  </motion.span>
                )}
              </button>
            </div>
          </div>

          {/* Nội dung theo chế độ xem (tuyệt đối không render dữ liệu thật phía sau lớp mờ ở gói Free) */}
          {viewMode === 'ribbon' ? (
            <ReconciliationRibbon
              items={serverResult.items}
              activeFilter={activeFilter}
              runKey={reconcileRunKey}
              crossSheetMatches={crossSheetResult?.matchesByInvoiceNo}
              crossSheetSearchedCount={crossSheetResult?.searchedSheetsCount}
              onJumpToSheet={(sheet) => handleSelectSheet(sheet)}
            />
          ) : viewMode === 'table' ? (
            plan.features.view_table ? (
              <ReconciliationTable
                items={serverResult.items}
                activeFilter={activeFilter}
              />
            ) : (
              <LockedFeaturePreview
                variant="table"
                onOpenUpgrade={() =>
                  setUpgradeModal({ open: true, reason: 'locked_table' })
                }
              />
            )
          ) : plan.features.raw_sheet ? (
            parsedSheet ? (
              <ExcelSheetViewer
                sheetData={parsedSheet}
                excelRowStatusMap={serverResult.excelRowStatusMap}
              />
            ) : (
              <div className="rounded-[12px] border border-line bg-surface p-8 text-center text-[13px] text-muted space-y-2">
                <p className="font-semibold text-ink">
                  Sheet Excel gốc không được lưu trên máy chủ để bảo mật dữ liệu kế toán
                </p>
                <p>
                  Để xem lại từng ô của sheet Excel gốc, hãy nạp lại file{' '}
                  <strong className="font-mono text-ink">
                    {activeResultMeta?.fileName}
                  </strong>{' '}
                  (không tốn thêm lượt).
                </p>
              </div>
            )
          ) : (
            <LockedFeaturePreview
              variant="excel"
              onOpenUpgrade={() =>
                setUpgradeModal({ open: true, reason: 'locked_excel' })
              }
            />
          )}

          {/* Thanh hành động dính đáy: Kết quả tự lưu -> hiện nhãn "Đã lưu" (mục 5) */}
          <div className="sticky bottom-[72px] lg:bottom-4 z-20 rounded-[12px] border border-line-strong bg-surface/95 backdrop-blur-sm px-4 py-3 shadow-[0_12px_32px_-8px_rgb(20_33_28/0.2)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] text-muted min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-ink font-mono">
                Sheet {serverResult.sheetName}
              </span>
              <span className="text-line-strong">·</span>
              <span>
                Khớp{' '}
                <strong className="font-mono text-ledger">
                  {serverResult.counts.matched}/{serverResult.counts.totalMyInvoices}
                </strong>{' '}
                HĐ
              </span>
              {(() => {
                const issues =
                  serverResult.counts.wrongOwner +
                  serverResult.counts.missingInExcel +
                  serverResult.counts.amountMismatch +
                  serverResult.counts.duplicateInExcel +
                  serverResult.counts.extraInExcel;
                return issues > 0 ? (
                  <>
                    <span className="text-line-strong">·</span>
                    <strong className="text-stamp font-mono">{issues} sai lệch</strong>
                  </>
                ) : null;
              })()}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setMessageModalOpen(true)}
              >
                <Copy className="w-4 h-4" strokeWidth={1.85} />
                Copy gửi kế toán
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => exportReconciliationToExcel(serverResult)}
              >
                <Download className="w-4 h-4" strokeWidth={1.85} />
                Xuất Excel
              </Button>
              <span
                className="inline-flex items-center gap-1.5 h-11 px-3.5 rounded-[8px] border border-ledger-border bg-ledger-soft text-ledger text-[13px] font-semibold"
                title={
                  activeResultMeta
                    ? `Đã lưu tự động lúc ${formatDateTimeDisplay(activeResultMeta.savedAt)}`
                    : 'Đã lưu tự động trên máy chủ'
                }
              >
                <Check className="w-4 h-4" strokeWidth={2.3} />
                <span>Đã lưu</span>
              </span>
            </div>
          </div>

          <AccountantMessagePreviewModal
            open={messageModalOpen}
            onClose={() => setMessageModalOpen(false)}
            result={serverResult}
          />
        </div>
      )}

      {/* Trạng thái chưa chọn sheet */}
      {!parsedSheet && workbookState && displayedStep !== 3 && (
        <div className="bg-surface border border-line rounded-[12px] p-10 text-center shadow-[0_1px_2px_rgb(20_33_28/0.04)]">
          <FileSpreadsheet className="w-9 h-9 text-muted mx-auto mb-3" strokeWidth={1.5} />
          <p className="app-card-title">Bạn chưa chọn Sheet để đối chiếu</p>
          <p className="app-subtext mt-1">
            Mỗi sheet thường tương ứng với một tháng doanh số (ví dụ: 092026, 102026).
          </p>
          <div className="mt-4">
            <Button variant="primary" size="md" onClick={() => setSheetModalOpen(true)}>
              Mở hộp thoại chọn Sheet
            </Button>
          </div>
        </div>
      )}

      {/* Lịch sử đối chiếu đã lưu (xem lại miễn phí; Free xem theo plans.history_months) */}
      {authenticated && reconciliationHistory.length > 0 && (
        <section
          aria-label="Lịch sử đối chiếu đã lưu"
          className="bg-surface border border-line rounded-[12px] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-ledger" strokeWidth={1.9} />
              <h2 className="app-card-title">
                Lịch sử đối chiếu đã lưu ({reconciliationHistory.length})
              </h2>
            </div>
            <div className="flex items-center gap-2 text-[12px] text-muted">
              {!plan.isPro && plan.historyMonths !== null && (
                <span>Gói Free hiển thị trong {plan.historyMonths} tháng gần nhất ·</span>
              )}
              <span>Xem lại không tốn lượt</span>
            </div>
          </div>

          <ul className="divide-y divide-line">
            {reconciliationHistory.slice(0, 10).map((snap) => {
              const issues =
                snap.counts.wrongOwner +
                snap.counts.missingInExcel +
                snap.counts.amountMismatch +
                snap.counts.duplicateInExcel +
                snap.counts.extraInExcel;
              const isOpening = loadingHistoryId === snap.id;
              const isCurrent = activeResultMeta?.reconciliationId === snap.id;

              return (
                <li
                  key={snap.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] hover:bg-paper/60 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">
                        {formatAccountingMonth(snap.accountingMonth)}
                      </span>
                      <span className="text-line-strong">·</span>
                      <span className="font-mono text-ledger font-medium">
                        Sheet {snap.sheetName}
                      </span>
                      <span className="text-muted truncate max-w-[240px]">
                        ({snap.excelFileName})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {formatDateTimeDisplay(snap.checkedAt)}
                      </span>
                      <span>·</span>
                      <span>
                        Khớp{' '}
                        <strong className="font-mono text-ink">
                          {snap.counts.matched}/{snap.counts.totalMyInvoices}
                        </strong>
                      </span>
                      {issues > 0 && (
                        <Badge tone="danger">{issues} sai lệch</Badge>
                      )}
                    </div>
                  </div>

                  <Button
                    variant={isCurrent ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={isOpening}
                    onClick={() => void handleOpenSavedHistory(snap.id)}
                  >
                    {isOpening ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : null}
                    {isCurrent ? 'Đang xem' : 'Xem lại'}
                  </Button>
                </li>
              );
            })}
          </ul>

          {!plan.isPro && plan.historyMonths !== null && (
            <div className="px-5 py-3 bg-paper border-t border-line flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
              <span>Cần tra cứu lịch sử đối chiếu cũ hơn {plan.historyMonths} tháng?</span>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-1 font-semibold text-ledger hover:underline"
              >
                <Crown className="w-3.5 h-3.5" strokeWidth={2} />
                Mở toàn bộ lịch sử với gói Pro
              </Link>
            </div>
          )}
        </section>
      )}

      {/* Modal hết lượt / mở khoá tính năng Pro */}
      <UpgradeModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal((prev) => ({ ...prev, open: false }))}
        reason={upgradeModal.reason}
        plan={plan}
      />
    </div>
  );
}
