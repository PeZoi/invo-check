'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { DraftInvoice, Invoice } from '@/types/invoice';
import { extractPagesFromPdf } from '@/lib/pdf/extractor';
import { parsePagesIntoDraftInvoices } from '@/lib/pdf/invoice-parser';
import { PdfDropzone } from '@/components/invoices/PdfDropzone';
import { PdfImportReviewModal } from '@/components/invoices/PdfImportReviewModal';
import { InvoiceTable } from '@/components/invoices/InvoiceTable';
import { InvoiceFormDrawer } from '@/components/invoices/InvoiceFormDrawer';
import { Button } from '@/components/ui/Button';
import {
  formatAccountingMonth,
  formatCurrency,
  normalizeInvoiceNo,
  toAccountingMonth,
} from '@/lib/utils/format';

function InvoicesPageInner() {
  const searchParams = useSearchParams();
  const shouldHighlightUpload = searchParams.get('upload') === '1';

  const {
    hydrated,
    invoices,
    selectedMonth,
    setSelectedMonth,
    addInvoices,
    updateInvoice,
    deleteInvoices,
    bulkChangeMonth,
  } = useAppData();

  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDrafts, setReviewDrafts] = useState<DraftInvoice[]>([]);
  const [reviewFiles, setReviewFiles] = useState<File[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);

  const monthInvoices = useMemo(() => {
    if (selectedMonth === 'ALL') return invoices;
    return invoices.filter((inv) => inv.accountingMonth === selectedMonth);
  }, [invoices, selectedMonth]);

  const monthStats = useMemo(() => {
    let totalAfter = 0;
    let totalBefore = 0;
    for (const inv of monthInvoices) {
      totalAfter += inv.totalAmount;
      totalBefore += inv.preTaxAmount ?? 0;
    }
    return {
      count: monthInvoices.length,
      totalAfter,
      totalBefore,
    };
  }, [monthInvoices]);

  const handleFilesSelected = async (files: File[]) => {
    setUploadError(null);
    setStatusBanner(null);
    setIsProcessingPdf(true);

    try {
      const existingSet = new Set(
        invoices.map((i) => normalizeInvoiceNo(i.invoiceNumber)).filter(Boolean)
      );

      // Xác định mốc ngày giờ mặc định: nếu đang chọn tháng hiện tại thì dùng đúng giờ hiện tại;
      // nếu đang lọc một tháng khác cụ thể thì vẫn dùng giờ hiện tại nhưng người dùng có thể đổi 1-click trong Modal.
      const defaultAddedAt = new Date().toISOString();
      const allDrafts: DraftInvoice[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgressText(`Đang đọc file ${i + 1}/${files.length}: ${file.name}`);
        const pages = await extractPagesFromPdf(file, (cur, total) => {
          setProgressText(
            `File ${i + 1}/${files.length} (${file.name}) — trang ${cur}/${total}`
          );
        });

        const parsed = parsePagesIntoDraftInvoices(pages, {
          sourceFileName: file.name,
          fileIndex: i,
          defaultAddedAt,
          existingNormalizedNumbers: existingSet,
        });
        allDrafts.push(...parsed);
      }

      if (allDrafts.length === 0) {
        setUploadError('Không tìm thấy trang nội dung nào trong các file PDF đã chọn.');
        return;
      }

      setReviewFiles(files);
      setReviewDrafts(allDrafts);
      setReviewOpen(true);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? `Lỗi đọc file PDF: ${err.message}`
          : 'Không thể đọc file PDF. Vui lòng kiểm tra lại định dạng file.'
      );
    } finally {
      setIsProcessingPdf(false);
      setProgressText('');
    }
  };

  const handleConfirmImport = (selectedDrafts: DraftInvoice[]) => {
    const saved = addInvoices(
      selectedDrafts.map((d) => ({
        invoiceNumber: d.invoiceNumber.trim(),
        invoiceSymbol: d.invoiceSymbol.trim() || undefined,
        buyerName: d.buyerName.trim(),
        buyerTaxCode: d.buyerTaxCode.trim() || undefined,
        totalAmount: d.totalAmount,
        preTaxAmount: d.preTaxAmount,
        vatAmount: d.vatAmount,
        invoiceDate: d.invoiceDate,
        addedAt: d.addedAt,
        sourceFileName: d.sourceFileName,
        sourcePages: d.sourcePages,
      }))
    );

    setReviewOpen(false);
    setReviewDrafts([]);
    setReviewFiles([]);

    if (saved.length > 0) {
      const targetYm = toAccountingMonth(saved[0].addedAt);
      if (selectedMonth !== 'ALL' && selectedMonth !== targetYm) {
        setSelectedMonth(targetYm);
      }
      setStatusBanner(
        `Đã lưu thành công ${saved.length} hoá đơn vào kỳ ${formatAccountingMonth(targetYm)}.`
      );
    }
  };

  const handleSaveDrawer = (
    data: {
      invoiceNumber: string;
      invoiceSymbol?: string;
      buyerName: string;
      buyerTaxCode?: string;
      totalAmount: number;
      preTaxAmount?: number;
      vatAmount?: number;
      invoiceDate?: string;
      addedAt: string;
      sourceFileName: string;
      note?: string;
    },
    editingId?: string
  ) => {
    if (editingId) {
      updateInvoice(editingId, data);
      setStatusBanner(`Đã cập nhật hoá đơn số ${data.invoiceNumber}.`);
    } else {
      addInvoices([data]);
      setStatusBanner(`Đã thêm hoá đơn số ${data.invoiceNumber}.`);
    }
  };

  if (!hydrated) {
    return (
      <div className="space-y-4">
        <div className="h-36 rounded-lg border border-slate-200 bg-white animate-pulse" />
        <div className="h-80 rounded-lg border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            Kỳ đang xem
          </div>
          <div className="flex flex-wrap items-baseline gap-3 mt-0.5">
            <h2 className="text-lg font-semibold text-slate-900">
              {selectedMonth === 'ALL'
                ? 'Tất cả các tháng'
                : formatAccountingMonth(selectedMonth)}
            </h2>
            <span className="text-xs text-slate-600">
              {monthStats.count} hoá đơn · Tổng sau VAT:{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {formatCurrency(monthStats.totalAfter)}
              </strong>
            </span>
          </div>
        </div>

        <Button
          variant="secondary"
          size="md"
          onClick={() => {
            setEditingInvoice(null);
            setDrawerOpen(true);
          }}
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          Nhập hoá đơn thủ công
        </Button>
      </div>

      {/* Banners */}
      {uploadError && (
        <div className="p-3.5 rounded-md border border-red-200 bg-red-50 flex items-center justify-between gap-3 text-xs text-red-800">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            {uploadError}
          </span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {statusBanner && (
        <div className="p-3.5 rounded-md border border-emerald-200 bg-emerald-50 flex items-center justify-between gap-3 text-xs text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            {statusBanner}
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* PDF Dropzone */}
      <div className={shouldHighlightUpload ? 'ring-2 ring-[#0F3D5E]/30 rounded-lg' : ''}>
        <PdfDropzone
          onFilesSelected={handleFilesSelected}
          isProcessing={isProcessingPdf}
          progressText={progressText}
        />
      </div>

      {/* Invoice Data Table */}
      <InvoiceTable
        invoices={monthInvoices}
        selectedMonthLabel={selectedMonth === 'ALL' ? 'tat-ca' : selectedMonth}
        onEdit={(inv) => {
          setEditingInvoice(inv);
          setDrawerOpen(true);
        }}
        onDelete={deleteInvoices}
        onBulkChangeMonth={bulkChangeMonth}
        onRequestUpload={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* PDF Import Review Modal */}
      <PdfImportReviewModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        drafts={reviewDrafts}
        files={reviewFiles}
        onChangeDrafts={setReviewDrafts}
        onConfirmSave={handleConfirmImport}
      />

      {/* Manual Add / Edit Drawer */}
      <InvoiceFormDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        editingInvoice={editingInvoice}
        defaultMonth={selectedMonth}
        onSave={handleSaveDrawer}
      />
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 rounded-lg border border-slate-200 bg-white animate-pulse" />
      }
    >
      <InvoicesPageInner />
    </Suspense>
  );
}
