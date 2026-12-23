'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Table2,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { AmountCompareMode } from '@/types/invoice';
import type { ExcelColumnMapping, ParsedSheetData } from '@/types/reconciliation';
import {
  extractSheetData,
  readExcelWorkbook,
  suggestSheetForMonth,
  type LoadedWorkbook,
} from '@/lib/excel/reader';
import { reconcileInvoicesWithExcel } from '@/lib/excel/reconciler';
import {
  buildAccountantSummaryText,
  exportReconciliationToExcel,
} from '@/lib/excel/exporter';
import { ExcelUploadCard } from '@/components/reconcile/ExcelUploadCard';
import { SheetSelectModal } from '@/components/reconcile/SheetSelectModal';
import { ColumnMappingPanel } from '@/components/reconcile/ColumnMappingPanel';
import {
  ReconciliationStats,
  type StatusFilter,
} from '@/components/reconcile/ReconciliationStats';
import { ReconciliationTable } from '@/components/reconcile/ReconciliationTable';
import { ExcelSheetViewer } from '@/components/reconcile/ExcelSheetViewer';
import { Button } from '@/components/ui/Button';
import {
  formatAccountingMonth,
  getCurrentAccountingMonth,
  normalizeVietnamese,
} from '@/lib/utils/format';

type ViewMode = 'report' | 'excel';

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
  const [viewMode, setViewMode] = useState<ViewMode>('report');

  const [isLoadingExcel, setIsLoadingExcel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [snapshotSavedNotice, setSnapshotSavedNotice] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    setCompareMode(settings.amountCompareMode);
    setCheckAmountMismatch(settings.checkAmountMismatch);
  }, [hydrated, settings.amountCompareMode, settings.checkAmountMismatch]);

  const suggestedSheet = useMemo(() => {
    if (!workbookState) return null;
    return suggestSheetForMonth(workbookState.sheetNames, activeMonth);
  }, [workbookState, activeMonth]);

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

  // Tự động pre-select tên chủ sở hữu mặc định từ Cài đặt khi đổi sheet
  useEffect(() => {
    if (!parsedSheet) return;
    if (settings.defaultOwnerNames.length > 0) {
      const normDefaults = new Set(settings.defaultOwnerNames.map(normalizeVietnamese));
      const matched = parsedSheet.uniqueOwners.filter((o) =>
        normDefaults.has(normalizeVietnamese(o))
      );
      if (matched.length > 0) {
        setSelectedOwners(matched);
      }
    }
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
      setActiveFilter('ALL');
      setSnapshotSavedNotice(false);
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
  };

  const handleCopySummary = async () => {
    if (!reconciliationResult) return;
    const text = buildAccountantSummaryText(reconciliationResult);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      setError('Trình duyệt chặn quyền sao chép tự động. Vui lòng dùng nút Xuất báo cáo Excel.');
    }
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
    return <div className="h-72 rounded-xl border border-[#E5E0D5] bg-white animate-pulse" />;
  }

  const currentStep = !parsedSheet ? 1 : selectedOwners.length === 0 ? 2 : 3;

  return (
    <div className="space-y-6">
      {/* Thanh tiêu đề & tiến trình 3 bước */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#101828] tracking-tight">
            Đối chiếu {formatAccountingMonth(activeMonth)}
          </h2>
          <p className="text-xs text-[#667085] mt-1">
            So khớp {monthInvoices.length} hoá đơn PDF trong kỳ với file tổng hợp Excel của kế toán.
          </p>
        </div>

        <ol className="flex items-center gap-2 text-xs">
          {[
            { num: 1, label: 'Nạp Excel' },
            { num: 2, label: 'Chọn tên KD' },
            { num: 3, label: 'Xem sai lệch' },
          ].map((step, i) => {
            const done = currentStep > step.num;
            const active = currentStep === step.num;
            return (
              <li key={step.num} className="flex items-center gap-2">
                {i > 0 && <span className="w-4 h-px bg-[#D3CCBE]" aria-hidden="true" />}
                <span
                  className={
                    active
                      ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0F1C2E] text-white font-semibold'
                      : done
                        ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#065F46] font-medium border border-[#A7F3D0]'
                        : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white text-[#667085] border border-[#E5E0D5]'
                  }
                >
                  <span className="font-mono text-[11px]">{step.num}</span>
                  <span>{step.label}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Cảnh báo nếu tháng này chưa có hoá đơn PDF nào */}
      {monthInvoices.length === 0 && (
        <div className="p-4 rounded-xl border border-[#FDE68A] bg-[#FEF7EC] flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#B45309]" strokeWidth={1.85} />
            <span>
              Bạn chưa có hoá đơn nào trong{' '}
              <strong>{formatAccountingMonth(activeMonth)}</strong>. Hãy tải PDF hoá đơn trước hoặc
              chọn đúng tháng ở thanh trên cùng.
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
        <div className="p-3.5 rounded-xl border border-red-200 bg-red-50/90 flex items-center justify-between text-xs text-red-900">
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

      {/* Bước 1: Upload Excel & Chọn Sheet qua Popup */}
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

      {/* Popup chọn / đổi Sheet */}
      {workbookState && (
        <SheetSelectModal
          open={sheetModalOpen}
          onClose={() => setSheetModalOpen(false)}
          fileName={workbookState.fileName}
          accountingMonth={activeMonth}
          sheetNames={workbookState.sheetNames}
          selectedSheet={selectedSheet}
          suggestedSheet={suggestedSheet}
          onSelectSheet={handleSelectSheet}
        />
      )}

      {/* Bước 2: Chọn Tên Chủ sở hữu & Ánh xạ cột */}
      {parsedSheet && (
        <ColumnMappingPanel
          sheetData={parsedSheet}
          selectedOwners={selectedOwners}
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
        />
      )}

      {/* Bước 3: Kết quả Đối chiếu & Bảng Chi tiết */}
      {reconciliationResult && parsedSheet && (
        <div className="space-y-4">
          {/* Thanh tiêu đề bước 3 + Các nút hành động */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div>
              <h3 className="text-base font-bold text-[#101828] tracking-tight">
                Kết quả đối chiếu — Sheet{' '}
                <span className="font-mono text-[#B45309]">{parsedSheet.sheetName}</span>
              </h3>
              <p className="text-xs text-[#667085] mt-0.5">
                Bấm vào từng thẻ trạng thái bên dưới để lọc nhanh các hoá đơn cần kiểm tra.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleCopySummary}>
                {copiedNotice ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} />
                ) : (
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.85} />
                )}
                {copiedNotice ? 'Đã sao chép báo cáo' : 'Copy gửi kế toán'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => exportReconciliationToExcel(reconciliationResult)}
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.85} />
                Xuất Excel đối chiếu
              </Button>
              <Button
                variant="accent"
                size="sm"
                onClick={handleSaveSnapshot}
                disabled={snapshotSavedNotice}
              >
                {snapshotSavedNotice ? (
                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" strokeWidth={1.85} />
                )}
                {snapshotSavedNotice ? 'Đã lưu vào Dashboard' : 'Lưu kết quả tháng này'}
              </Button>
            </div>
          </div>

          {/* 6 thẻ thống kê trạng thái */}
          <ReconciliationStats
            result={reconciliationResult}
            activeFilter={activeFilter}
            onSelectFilter={setActiveFilter}
          />

          {/* Bộ chuyển đổi Chế độ xem: Báo cáo đối chiếu vs Bảng Sheet Excel gốc */}
          <div className="flex items-center justify-between border-b border-[#E5E0D5]">
            <div className="flex items-center gap-1 -mb-px">
              <button
                type="button"
                onClick={() => setViewMode('report')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'report'
                    ? 'border-[#B45309] text-[#102A43]'
                    : 'border-transparent text-[#667085] hover:text-[#101828]'
                }`}
              >
                <FileCheck2 className="w-4 h-4" strokeWidth={1.85} />
                Báo cáo đối chiếu ({reconciliationResult.items.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('excel')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  viewMode === 'excel'
                    ? 'border-[#B45309] text-[#102A43]'
                    : 'border-transparent text-[#667085] hover:text-[#101828]'
                }`}
              >
                <Table2 className="w-4 h-4" strokeWidth={1.85} />
                Bảng Sheet Excel gốc ({parsedSheet.rows.length} dòng)
              </button>
            </div>
          </div>

          {viewMode === 'report' ? (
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
        </div>
      )}

      {/* Trạng thái trống khi chưa chọn sheet */}
      {!parsedSheet && workbookState && (
        <div className="bg-white border border-[#E5E0D5] rounded-xl p-10 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <FileSpreadsheet
            className="w-9 h-9 text-[#98A2B3] mx-auto mb-3"
            strokeWidth={1.5}
          />
          <p className="text-sm font-semibold text-[#101828]">
            Bạn chưa chọn Sheet để đối chiếu
          </p>
          <p className="text-xs text-[#667085] mt-1">
            Mỗi sheet thường tương ứng với một tháng doanh số (ví dụ: 092026, 102026).
          </p>
          <div className="mt-4">
            <Button variant="primary" size="sm" onClick={() => setSheetModalOpen(true)}>
              Mở hộp thoại chọn Sheet
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
