'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileSearch2,
  FileSpreadsheet,
  GitCompareArrows,
  List,
  Pencil,
  Table2,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { AmountCompareMode } from '@/types/invoice';
import type { ExcelColumnMapping, ParsedSheetData } from '@/types/reconciliation';
import {
  checkSheetPeriodMismatch,
  extractSheetData,
  findMissingInvoicesInOtherSheets,
  readExcelWorkbook,
  type CrossSheetSearchResult,
  type LoadedWorkbook,
} from '@/lib/excel/reader';
import { reconcileInvoicesWithExcel } from '@/lib/excel/reconciler';
import { exportReconciliationToExcel } from '@/lib/excel/exporter';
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
import { AccountantMessagePreviewModal } from '@/components/reconcile/AccountantMessagePreviewModal';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  formatAccountingMonth,
  getCurrentAccountingMonth,
  normalizeVietnamese,
} from '@/lib/utils/format';

type ViewMode = 'ribbon' | 'table' | 'excel';
type ReconcileStep = 1 | 2 | 3;

export default function ReconcilePage() {
  const {
    hydrated,
    invoices,
    settings,
    selectedMonth,
    setSelectedMonth,
    updateSettings,
    saveReconciliationSnapshot,
  } = useAppData();

  // Trang đối chiếu luôn cần 1 kỳ tháng cụ thể (nếu đang ở ALL thì chuyển sang tháng gần nhất)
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

  // Trạng thái bước thực sự (khớp hoàn toàn với nội dung đang hiển thị)
  const [activeStep, setActiveStep] = useState<ReconcileStep>(1);
  const [highlightOwnerPicker, setHighlightOwnerPicker] = useState(false);
  const ownerSectionRef = useRef<HTMLDivElement | null>(null);

  const [isLoadingExcel, setIsLoadingExcel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshotSavedNotice, setSnapshotSavedNotice] = useState(false);
  const [crossSheetResult, setCrossSheetResult] = useState<CrossSheetSearchResult | null>(null);
  const [isSearchingOtherSheets, setIsSearchingOtherSheets] = useState(false);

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

  // Tự động pre-select tên chủ sở hữu khi đổi sheet: ưu tiên giữ tên vừa chọn (nếu có trên sheet mới),
  // sau đó xét tên mặc định từ Cài đặt; nếu khớp thì đi thẳng sang Bước 3, ngược lại dừng ở Bước 2.
  useEffect(() => {
    if (!parsedSheet) {
      setActiveStep(1);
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
        setActiveStep(3);
        return;
      }
    }
    setSelectedOwners([]);
    setActiveStep(2);
  }, [parsedSheet?.sheetName, settings.defaultOwnerNames]); // eslint-disable-line react-hooks/exhaustive-deps

  const reconciliationResult = useMemo(() => {
    if (!parsedSheet) return null;
    return reconcileInvoicesWithExcel({
      accountingMonth: activeMonth,
      myInvoices: monthInvoices,
      sheetData: parsedSheet,
      selectedOwners,
      compareMode,
      checkAmountMismatch,
      amountTolerance: settings.amountTolerance,
    });
  }, [
    parsedSheet,
    activeMonth,
    monthInvoices,
    selectedOwners,
    compareMode,
    checkAmountMismatch,
    settings.amountTolerance,
  ]);

  const handleFileSelected = async (file: File) => {
    setError(null);
    setIsLoadingExcel(true);
    try {
      const loaded = await readExcelWorkbook(file);
      if (loaded.sheetNames.length === 0) {
        setError('File Excel không chứa sheet nào.');
        return;
      }
      setWorkbookState(loaded);
      setSelectedSheet(null); // Bắt buộc người dùng chọn sheet qua popup
      setMappingOverride({});
      setSelectedOwners([]);
      setActiveFilter('ALL');
      setSnapshotSavedNotice(false);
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
    setSnapshotSavedNotice(false);
    setCrossSheetResult(null);
  };

  // Ưu tiên 2 (Mục 6): Tìm hoá đơn "thiếu" ở các sheet tháng khác trong cùng file Excel
  const handleSearchMissingInOtherSheets = () => {
    if (!workbookState || !selectedSheet || !reconciliationResult) return;
    const missingNos = reconciliationResult.items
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
      // Nếu đang xem dạng khác, lọc sang Thiếu trên Excel hoặc giữ nguyên để người dùng thấy kết quả
      if (viewMode === 'excel') setViewMode('ribbon');
    }, 10);
  };

  const handleJumpToSelectOwner = () => {
    setActiveStep(2);
    setHighlightOwnerPicker(true);
    setTimeout(() => {
      ownerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    setTimeout(() => setHighlightOwnerPicker(false), 2600);
  };

  const handleSaveSnapshot = () => {
    if (!reconciliationResult || !workbookState) return;
    saveReconciliationSnapshot({
      accountingMonth: activeMonth,
      excelFileName: workbookState.fileName,
      sheetName: reconciliationResult.sheetName,
      selectedOwners: reconciliationResult.selectedOwners,
      checkedAt: new Date().toISOString(),
      counts: reconciliationResult.counts,
      myTotalAmount: reconciliationResult.myTotalAmount,
      excelOwnerTotalAmount: reconciliationResult.excelOwnerTotalAmount,
    });
    setSnapshotSavedNotice(true);
  };

  if (!hydrated) {
    return (
      <div className="space-y-6">
        <div className="h-14 rounded-[12px] bg-surface-subtle animate-pulse" />
        <div className="h-72 rounded-[12px] border border-line bg-surface animate-pulse" />
      </div>
    );
  }

  // Bước thực tế đang hiển thị trên màn hình (luôn khớp 100% với nội dung đang render)
  const displayedStep: ReconcileStep = !parsedSheet ? 1 : activeStep;
  const hasOwnerCol = parsedSheet ? parsedSheet.mapping.ownerCol !== null : true;
  const reconcileRunKey = `${activeMonth}::${selectedSheet || ''}::${selectedOwners.join(',')}::${compareMode}::${checkAmountMismatch}`;

  return (
    <div className="space-y-6">
      {/* Tiêu đề duy nhất cùng hàng với chọn kỳ và thanh tiến trình 3 bước */}
      <PageHeader
        title={`Đối chiếu ${formatAccountingMonth(activeMonth)}`}
        description={`So khớp ${monthInvoices.length} hoá đơn PDF trong kỳ với file tổng hợp Excel của kế toán.`}
        allowAllMonths={false}
        actions={
          <ol className="flex flex-wrap items-center gap-1.5 text-[13px]" aria-label="Tiến trình đối chiếu 3 bước">
            {[
              { num: 1 as ReconcileStep, label: 'Nạp Excel' },
              { num: 2 as ReconcileStep, label: 'Chọn tên KD' },
              { num: 3 as ReconcileStep, label: 'Xem sai lệch' },
            ].map((step, i) => {
              const isActive = displayedStep === step.num;
              const isStep1Done = step.num === 1 && Boolean(parsedSheet) && displayedStep > 1;
              const isStep2Done =
                step.num === 2 &&
                Boolean(parsedSheet) &&
                displayedStep > 2 &&
                selectedOwners.length > 0;
              const isStep2SkippedWarning =
                step.num === 2 &&
                Boolean(parsedSheet) &&
                displayedStep > 2 &&
                selectedOwners.length === 0;
              const done = isStep1Done || isStep2Done;
              const canClick =
                step.num === 1 || (Boolean(parsedSheet) && (step.num === 2 || step.num === 3));

              return (
                <li key={step.num} className="flex items-center gap-1.5">
                  {i > 0 && <span className="w-3 h-px bg-line-strong" aria-hidden="true" />}
                  <button
                    type="button"
                    disabled={!canClick}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => {
                      if (!canClick) return;
                      setActiveStep(step.num);
                    }}
                    className={
                      isActive
                        ? 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-ledger-solid text-[#FFFDF8] font-semibold cursor-pointer'
                        : done
                          ? 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-ledger-soft text-ledger font-medium border border-ledger-border hover:bg-ledger-soft/80 cursor-pointer transition-colors'
                          : isStep2SkippedWarning
                            ? 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-stamp-soft text-stamp font-medium border border-dashed border-stamp hover:bg-stamp-soft/80 cursor-pointer transition-colors'
                            : canClick
                              ? 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface text-muted border border-line hover:border-ink cursor-pointer transition-colors'
                              : 'inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface text-muted/60 border border-line cursor-not-allowed'
                    }
                  >
                    <span className="font-mono text-[12px]">
                      {done ? <Check className="w-3.5 h-3.5" strokeWidth={2.5} /> : step.num}
                    </span>
                    <span>
                      {isStep2SkippedWarning ? 'Chưa chọn tên KD' : step.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        }
      />

      {/* Lỗi 3 (Mục 2): Cảnh báo rõ khi kỳ đang chọn lệch với sheet đối chiếu & gợi ý đúng sheet */}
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
                ) : (
                  ' Không tìm thấy sheet trùng khớp kỳ này trong file Excel.'
                )}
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

      {/* Cảnh báo nếu tháng này chưa có hoá đơn PDF nào */}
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
          <Link href="/invoices?upload=1">
            <Button variant="secondary" size="sm">
              Đi tới Quản lý hoá đơn
            </Button>
          </Link>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-[12px] border border-stamp-border bg-stamp-soft flex items-center justify-between text-[13px] text-stamp">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-medium underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Bước 1: Khi đang ở Bước 1 hiển thị đầy đủ; khi đã qua Bước 1 thu gọn thành 1 dòng tóm tắt bấm để sửa */}
      {displayedStep === 1 ? (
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
        workbookState &&
        selectedSheet && (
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
                title={workbookState.fileName}
              >
                {workbookState.fileName}
              </span>
              <span className="text-line-strong">·</span>
              <span className="text-muted">
                Sheet <strong className="font-mono text-ledger">{selectedSheet}</strong>
              </span>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="secondary" size="sm" onClick={() => setSheetModalOpen(true)}>
                Đổi sheet
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setActiveStep(1)}>
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                Đổi file
              </Button>
            </div>
          </div>
        )
      )}

      {/* Popup chọn / đổi Sheet */}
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

      {/* Bước 2: Khi đang ở Bước 2 hiển thị đầy đủ; khi đang ở Bước 3 thu gọn thành dòng tóm tắt bấm để sửa */}
      {parsedSheet && displayedStep === 2 && (
        <div ref={ownerSectionRef}>
          <ColumnMappingPanel
            sheetData={parsedSheet}
            selectedOwners={selectedOwners}
            defaultOwners={settings.defaultOwnerNames}
            onChangeSelectedOwners={setSelectedOwners}
            onSaveDefaultOwners={(owners) =>
              updateSettings({ defaultOwnerNames: owners })
            }
            onChangeMapping={(patch) =>
              setMappingOverride((prev) => ({ ...prev, ...patch }))
            }
            compareMode={compareMode}
            onChangeCompareMode={setCompareMode}
            checkAmountMismatch={checkAmountMismatch}
            onToggleCheckAmount={setCheckAmountMismatch}
            showProceedActions
            onProceedToResults={() => setActiveStep(3)}
            highlightOwnerPicker={highlightOwnerPicker}
          />
        </div>
      )}

      {parsedSheet && displayedStep === 3 && (
        <div className="px-4 py-3 rounded-[12px] border border-line bg-surface flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <button
            type="button"
            onClick={handleJumpToSelectOwner}
            className="flex flex-wrap items-center gap-2.5 min-w-0 text-left cursor-pointer group"
          >
            <span
              className={
                selectedOwners.length > 0 && hasOwnerCol
                  ? 'inline-flex items-center justify-center w-5 h-5 rounded-full bg-ledger-soft text-ledger shrink-0'
                  : 'inline-flex items-center justify-center w-5 h-5 rounded-full bg-stamp-soft text-stamp border border-dashed border-stamp font-semibold shrink-0'
              }
            >
              {selectedOwners.length > 0 && hasOwnerCol ? (
                <Check className="w-3 h-3" strokeWidth={2.5} />
              ) : (
                '!'
              )}
            </span>
            <span className="font-semibold text-ink">Bước 2:</span>
            {selectedOwners.length > 0 && hasOwnerCol ? (
              <span className="text-muted group-hover:text-ink transition-colors">
                Tên KD: <strong className="text-ink">{selectedOwners.join(', ')}</strong>
              </span>
            ) : (
              <span className="text-stamp font-medium">
                Chưa chọn tên KD (chưa kiểm tra nhầm người &amp; dư trên Excel)
              </span>
            )}
            <span className="text-line-strong">·</span>
            <span className="text-muted">
              {checkAmountMismatch
                ? compareMode === 'after_vat'
                  ? 'So khớp Sau VAT'
                  : 'So khớp Trước VAT'
                : 'Không so lệch tiền'}
            </span>
          </button>
          <Button variant="secondary" size="sm" onClick={handleJumpToSelectOwner}>
            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
            {selectedOwners.length > 0 ? 'Sửa tên KD / cột' : 'Chọn tên của bạn'}
          </Button>
        </div>
      )}

      {/* Bước 3: Chỉ hiển thị kết quả khi thực sự đang ở Bước 3 */}
      {displayedStep === 3 && reconciliationResult && parsedSheet && (
        <div className="space-y-5">
          {/* 6 thẻ thống kê trạng thái + Thanh cân đối */}
          <ReconciliationStats
            result={reconciliationResult}
            activeFilter={activeFilter}
            onSelectFilter={setActiveFilter}
            hasOwnerColumn={hasOwnerCol}
            onRequestSelectOwner={handleJumpToSelectOwner}
            runKey={reconcileRunKey}
          />

          {/* Ưu tiên 2 (Mục 6): Tìm hoá đơn "thiếu" ở các sheet tháng khác */}
          {reconciliationResult.counts.missingInExcel > 0 &&
            workbookState &&
            workbookState.sheetNames.length > 1 && (
              <div className="rounded-[12px] border border-rust-border bg-rust-soft/55 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div className="flex items-center gap-2.5 text-ink min-w-0">
                  <FileSearch2 className="w-4 h-4 text-rust shrink-0" strokeWidth={1.9} />
                  <span>
                    Có{' '}
                    <strong className="font-mono text-rust">
                      {reconciliationResult.counts.missingInExcel} hoá đơn thiếu
                    </strong>{' '}
                    trên sheet <strong className="font-mono">{parsedSheet.sheetName}</strong>.
                    {crossSheetResult ? (
                      <>
                        {' '}
                        Đã quét <strong className="font-mono">{crossSheetResult.searchedSheetsCount}</strong>{' '}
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
                  <FileSearch2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                  {isSearchingOtherSheets
                    ? 'Đang quét các sheet...'
                    : crossSheetResult
                      ? 'Quét lại các sheet khác'
                      : `Tìm ở ${workbookState.sheetNames.length - 1} sheet khác`}
                </Button>
              </div>
            )}

          {/* Bộ chuyển đổi Chế độ xem: Dải đối chiếu (mặc định) / Dạng bảng / Sheet Excel gốc */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
            <div className="flex flex-wrap items-center gap-1 -mb-px" role="tablist" aria-label="Chế độ xem kết quả">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'ribbon'}
                onClick={() => setViewMode('ribbon')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'ribbon'
                    ? 'border-ledger text-ledger'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <GitCompareArrows className="w-4 h-4" strokeWidth={1.9} />
                Dải đối chiếu ({reconciliationResult.items.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'border-ledger text-ledger'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <List className="w-4 h-4" strokeWidth={1.9} />
                Dạng bảng
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'excel'}
                onClick={() => setViewMode('excel')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'excel'
                    ? 'border-ledger text-ledger'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <Table2 className="w-4 h-4" strokeWidth={1.9} />
                Sheet gốc ({parsedSheet.rows.length})
              </button>
            </div>
          </div>

          {viewMode === 'ribbon' ? (
            <ReconciliationRibbon
              items={reconciliationResult.items}
              activeFilter={activeFilter}
              runKey={reconcileRunKey}
              crossSheetMatches={crossSheetResult?.matchesByInvoiceNo}
              crossSheetSearchedCount={crossSheetResult?.searchedSheetsCount}
              onJumpToSheet={(sheet) => handleSelectSheet(sheet)}
            />
          ) : viewMode === 'table' ? (
            <ReconciliationTable
              items={reconciliationResult.items}
              activeFilter={activeFilter}
            />
          ) : (
            <ExcelSheetViewer
              sheetData={parsedSheet}
              excelRowStatusMap={reconciliationResult.excelRowStatusMap}
            />
          )}

          {/* Thanh hành động dính đáy: Copy gửi kế toán (xem trước), Xuất Excel, Lưu kết quả */}
          <div className="sticky bottom-[72px] lg:bottom-4 z-20 rounded-[12px] border border-line-strong bg-surface/95 backdrop-blur-sm px-4 py-3 shadow-[0_12px_32px_-8px_rgb(20_33_28/0.2)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] text-muted min-w-0">
              <span className="font-semibold text-ink font-mono">
                Sheet {parsedSheet.sheetName}
              </span>
              <span className="mx-2 text-line-strong">·</span>
              <span>
                Khớp{' '}
                <strong className="font-mono text-ledger">
                  {reconciliationResult.counts.matched}/{reconciliationResult.counts.totalMyInvoices}
                </strong>{' '}
                HĐ
              </span>
              {(() => {
                const issues =
                  reconciliationResult.counts.wrongOwner +
                  reconciliationResult.counts.missingInExcel +
                  reconciliationResult.counts.amountMismatch +
                  reconciliationResult.counts.duplicateInExcel +
                  reconciliationResult.counts.extraInExcel;
                return issues > 0 ? (
                  <>
                    <span className="mx-2 text-line-strong">·</span>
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
                onClick={() => exportReconciliationToExcel(reconciliationResult)}
              >
                <Download className="w-4 h-4" strokeWidth={1.85} />
                Xuất Excel
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleSaveSnapshot}
                disabled={snapshotSavedNotice}
              >
                {snapshotSavedNotice ? (
                  <Check className="w-4 h-4" strokeWidth={2.2} />
                ) : (
                  <BookmarkPlus className="w-4 h-4" strokeWidth={1.85} />
                )}
                {snapshotSavedNotice ? 'Đã lưu kết quả' : 'Lưu kết quả'}
              </Button>
            </div>
          </div>

          {/* Modal xem trước tin nhắn gửi kế toán */}
          <AccountantMessagePreviewModal
            open={messageModalOpen}
            onClose={() => setMessageModalOpen(false)}
            result={reconciliationResult}
          />
        </div>
      )}

      {/* Trạng thái trống khi chưa chọn sheet */}
      {!parsedSheet && workbookState && (
        <div className="bg-surface border border-line rounded-[12px] p-10 text-center shadow-[0_1px_2px_rgb(20_33_28/0.04)]">
          <FileSpreadsheet
            className="w-9 h-9 text-muted mx-auto mb-3"
            strokeWidth={1.5}
          />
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
    </div>
  );
}
