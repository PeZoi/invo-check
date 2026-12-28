'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  Plus,
  Undo2,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { DraftInvoice, Invoice } from '@/types/invoice';
import { extractPagesFromPdf, renderPdfPageToCanvas } from '@/lib/pdf/extractor';
import { parsePagesIntoDraftInvoices } from '@/lib/pdf/invoice-parser';
import { saveInvoicePreviewImages } from '@/lib/storage/pdf-preview-cache';
import { PdfDropzone } from '@/components/invoices/PdfDropzone';
import { PdfImportReviewModal } from '@/components/invoices/PdfImportReviewModal';
import { InvoiceTable } from '@/components/invoices/InvoiceTable';
import { InvoiceFormDrawer } from '@/components/invoices/InvoiceFormDrawer';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  formatAccountingMonth,
  formatCurrency,
  normalizeInvoiceNo,
  truncateMiddleFileName,
} from '@/lib/utils/format';

interface UploadQueueItem {
  id: string;
  fileName: string;
  currentPage: number;
  totalPages: number;
  status: 'pending' | 'reading' | 'ok' | 'needs_review' | 'error';
  invoiceCount: number;
  warningCount: number;
  errorMessage?: string;
}

function InvoicesPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const shouldHighlightUpload = searchParams.get('upload') === '1';
  const focusInvoiceId = searchParams.get('focus');

  const {
    hydrated,
    invoices,
    selectedMonth,
    setSelectedMonth,
    addInvoices,
    updateInvoice,
    deleteInvoices,
    restoreInvoices,
    bulkChangeMonth,
  } = useAppData();

  const prefersReduced = useReducedMotion();
  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [recentlyAddedIds, setRecentlyAddedIds] = useState<Set<string>>(new Set());

  // Toast Hoàn tác kéo dài 6s sau khi xoá hoá đơn
  const [undoToast, setUndoToast] = useState<{ items: Invoice[]; message: string } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDrafts, setReviewDrafts] = useState<DraftInvoice[]>([]);
  const [reviewFiles, setReviewFiles] = useState<File[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);

  // Lớp phủ kéo thả toàn trang khi đã có hoá đơn
  const [pageDragging, setPageDragging] = useState(false);
  const dragDepthRef = useRef(0);

  // Hỗ trợ mở thẳng ngăn chi tiết hoá đơn khi chọn từ bảng lệnh Ctrl/Cmd + K
  useEffect(() => {
    if (!hydrated || !focusInvoiceId) return;
    const found = invoices.find((inv) => inv.id === focusInvoiceId);
    if (found) {
      setEditingInvoice(found);
      setDrawerOpen(true);
      router.replace('/invoices', { scroll: false });
    }
  }, [hydrated, focusInvoiceId, invoices, router]);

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

  const handleFilesSelected = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setUploadError(null);
      setStatusBanner(null);
      setIsProcessingPdf(true);

      const initialQueue: UploadQueueItem[] = files.map((file, idx) => ({
        id: `${idx}-${file.name}-${file.size}`,
        fileName: file.name,
        currentPage: 0,
        totalPages: 0,
        status: 'pending',
        invoiceCount: 0,
        warningCount: 0,
      }));
      setUploadQueue(initialQueue);

      try {
        const existingSet = new Set(
          invoices.map((i) => normalizeInvoiceNo(i.invoiceNumber)).filter(Boolean)
        );
        const defaultAddedAt = new Date().toISOString();
        const allDrafts: DraftInvoice[] = [];

        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const itemId = initialQueue[i].id;

          setProgressText(`Đang đọc file ${i + 1}/${files.length}: ${file.name}`);
          setUploadQueue((prev) =>
            prev.map((q) => (q.id === itemId ? { ...q, status: 'reading' } : q))
          );

          try {
            const pages = await extractPagesFromPdf(file, (cur, total) => {
              setProgressText(
                `File ${i + 1}/${files.length} (${file.name}) — trang ${cur}/${total}`
              );
              setUploadQueue((prev) =>
                prev.map((q) =>
                  q.id === itemId ? { ...q, currentPage: cur, totalPages: total } : q
                )
              );
            });

            const parsed = parsePagesIntoDraftInvoices(pages, {
              sourceFileName: file.name,
              fileIndex: i,
              defaultAddedAt,
              existingNormalizedNumbers: existingSet,
            });
            allDrafts.push(...parsed);

            const warningCount = parsed.filter((d) => d.warnings.length > 0).length;
            setUploadQueue((prev) =>
              prev.map((q) =>
                q.id === itemId
                  ? {
                      ...q,
                      currentPage: pages.length,
                      totalPages: pages.length,
                      invoiceCount: parsed.length,
                      warningCount,
                      status: warningCount > 0 ? 'needs_review' : 'ok',
                    }
                  : q
              )
            );
          } catch (fileErr) {
            setUploadQueue((prev) =>
              prev.map((q) =>
                q.id === itemId
                  ? {
                      ...q,
                      status: 'error',
                      errorMessage:
                        fileErr instanceof Error ? fileErr.message : 'Không đọc được file PDF',
                    }
                  : q
              )
            );
          }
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
    },
    [invoices]
  );

  // Kéo file vào bất kỳ đâu trên trang -> hiện lớp phủ nhận file
  useEffect(() => {
    const isFileDrag = (e: DragEvent) => {
      return Boolean(e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files'));
    };

    const handleDragEnter = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setPageDragging(true);
    };

    const handleDragOver = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setPageDragging(false);
      }
    };

    const handleDrop = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setPageDragging(false);
      if (isProcessingPdf) return;
      const dropped = Array.from(e.dataTransfer?.files || []).filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      if (dropped.length > 0) {
        void handleFilesSelected(dropped);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [handleFilesSelected, isProcessingPdf]);

  // Render nhẹ tối đa 2 trang đầu của từng hoá đơn PDF vào IndexedDB để xem lại trong ngăn 560px
  const cachePdfPreviewsInBackground = (
    savedInvoices: Invoice[],
    drafts: DraftInvoice[],
    files: File[]
  ) => {
    void (async () => {
      for (let idx = 0; idx < savedInvoices.length; idx++) {
        const inv = savedInvoices[idx];
        const draft = drafts[idx];
        const file = draft ? files[draft.fileIndex] : undefined;
        if (!file) continue;
        try {
          const pages = (draft.sourcePages || [1]).slice(0, 2);
          const dataUrls: string[] = [];
          for (const pageNo of pages) {
            const canvas = document.createElement('canvas');
            await renderPdfPageToCanvas(file, pageNo, canvas, 0.9);
            dataUrls.push(canvas.toDataURL('image/jpeg', 0.72));
          }
          if (dataUrls.length > 0) {
            await saveInvoicePreviewImages(inv.id, dataUrls);
          }
        } catch {
          // Không làm gián đoạn quá trình lưu nếu ảnh xem trước lỗi
        }
      }
    })();
  };

  const handleConfirmImport = (selectedDrafts: DraftInvoice[]) => {
    const filesSnapshot = [...reviewFiles];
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
        accountingMonth: d.accountingMonth,
        addedAt: d.addedAt,
        sourceFileName: d.sourceFileName,
        sourcePages: d.sourcePages,
      }))
    );

    cachePdfPreviewsInBackground(saved, selectedDrafts, filesSnapshot);

    setReviewOpen(false);
    setReviewDrafts([]);
    setReviewFiles([]);

    if (saved.length > 0) {
      // Đánh dấu các hoá đơn vừa thêm để chạy hiệu ứng tách tờ bay vào bảng (450ms, stagger 90ms)
      const addedIdSet = new Set(saved.map((inv) => inv.id));
      setRecentlyAddedIds(addedIdSet);
      setTimeout(() => setRecentlyAddedIds(new Set()), 2200);

      const uniqueMonths = Array.from(new Set(saved.map((inv) => inv.accountingMonth))).sort();
      const targetYm = uniqueMonths[uniqueMonths.length - 1];
      if (selectedMonth !== 'ALL' && !uniqueMonths.includes(selectedMonth)) {
        setSelectedMonth(targetYm);
      }
      const periodText =
        uniqueMonths.length === 1
          ? formatAccountingMonth(uniqueMonths[0])
          : uniqueMonths.map(formatAccountingMonth).join(', ');
      setStatusBanner(
        `Đã lưu thành công ${saved.length} hoá đơn vào ${periodText}.`
      );
    }
  };

  const handleDeleteWithUndo = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const removed = invoices.filter((inv) => idSet.has(inv.id));
      if (removed.length === 0) return;

      deleteInvoices(ids);

      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      const msg =
        removed.length === 1
          ? `Đã xoá hoá đơn #${removed[0].invoiceNumber}`
          : `Đã xoá ${removed.length} hoá đơn`;
      setUndoToast({ items: removed, message: msg });

      undoTimerRef.current = setTimeout(() => {
        setUndoToast(null);
      }, 6000);
    },
    [invoices, deleteInvoices]
  );

  const handleUndoDelete = () => {
    if (!undoToast) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    restoreInvoices(undoToast.items);
    setStatusBanner(`Đã hoàn tác ${undoToast.items.length} hoá đơn.`);
    setUndoToast(null);
  };

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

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
      accountingMonth: string;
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
      <div className="space-y-6">
        <div className="h-14 rounded-[12px] bg-surface-subtle animate-pulse" />
        <div className="h-20 rounded-[12px] border border-line bg-surface animate-pulse" />
        <div className="h-80 rounded-[12px] border border-line bg-surface animate-pulse" />
      </div>
    );
  }

  const hasExistingInvoices = invoices.length > 0;

  return (
    <div className="space-y-6">
      {/* Tiêu đề duy nhất cùng hàng với chọn kỳ và nút chính */}
      <PageHeader
        title="Quản lý hoá đơn"
        description={
          <span>
            {selectedMonth === 'ALL' ? 'Tất cả các tháng' : formatAccountingMonth(selectedMonth)} ·{' '}
            <strong className="font-semibold text-ink font-mono">{monthStats.count}</strong> hoá
            đơn · Tổng sau VAT{' '}
            <strong className="font-mono tabular-nums font-medium text-ledger">
              <RollingNumber value={monthStats.totalAfter} formatter={formatCurrency} />
            </strong>
          </span>
        }
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setEditingInvoice(null);
              setDrawerOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.85} />
            Nhập thủ công
          </Button>
        }
      />

      {/* Banners */}
      {uploadError && (
        <div className="p-3.5 rounded-[12px] border border-stamp-border bg-stamp-soft flex items-center justify-between gap-3 text-[13px] text-stamp">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.85} />
            {uploadError}
          </span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {statusBanner && (
        <div className="p-3.5 rounded-[12px] border border-ledger-border bg-ledger-soft flex items-center justify-between gap-3 text-[13px] text-ledger">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.85} />
            {statusBanner}
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Vùng kéo thả PDF: lớn khi trống, thu thành thanh 72px khi đã có dữ liệu */}
      <div className={shouldHighlightUpload ? 'ring-2 ring-ledger/40 rounded-[12px]' : ''}>
        <PdfDropzone
          onFilesSelected={handleFilesSelected}
          isProcessing={isProcessingPdf}
          progressText={progressText}
          compact={hasExistingInvoices}
        />
      </div>

      {/* Hàng đợi tải lên: từng file, từng trang, trạng thái đọc được hay cần kiểm tra */}
      {uploadQueue.length > 0 && (
        <section
          aria-label="Hàng đợi đọc PDF"
          className="bg-surface border border-line rounded-[12px] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-ink">
              Hàng đợi đọc PDF ({uploadQueue.length} file)
            </h2>
            {!isProcessingPdf && (
              <button
                type="button"
                onClick={() => setUploadQueue([])}
                aria-label="Đóng danh sách hàng đợi"
                className="p-1 rounded-[6px] text-muted hover:text-ink hover:bg-paper cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <ul className="divide-y divide-line">
            {uploadQueue.map((item) => (
              <li
                key={item.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-[13px]"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  {item.status === 'reading' ? (
                    <Loader2 className="w-4 h-4 animate-spin text-ledger shrink-0" />
                  ) : item.status === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-ledger shrink-0" strokeWidth={2} />
                  ) : item.status === 'needs_review' ? (
                    <AlertTriangle className="w-4 h-4 text-amber shrink-0" strokeWidth={2} />
                  ) : item.status === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-stamp shrink-0" strokeWidth={2} />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-line-strong shrink-0" />
                  )}

                  <div className="min-w-0">
                    <div className="font-mono text-ink truncate" title={item.fileName}>
                      {truncateMiddleFileName(item.fileName, 36)}
                    </div>
                    <div className="text-[12px] text-muted">
                      {item.status === 'error'
                        ? item.errorMessage
                        : item.totalPages > 0
                          ? `Trang ${item.currentPage}/${item.totalPages}${
                              item.invoiceCount > 0 ? ` · ${item.invoiceCount} hoá đơn` : ''
                            }`
                          : 'Đang chờ xử lý...'}
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  {item.status === 'reading' && <Badge tone="neutral">Đang đọc</Badge>}
                  {item.status === 'pending' && <Badge tone="neutral">Chờ đọc</Badge>}
                  {item.status === 'ok' && <Badge tone="success">Đọc được</Badge>}
                  {item.status === 'needs_review' && (
                    <Badge tone="warning">Cần kiểm tra ({item.warningCount})</Badge>
                  )}
                  {item.status === 'error' && <Badge tone="danger">Lỗi đọc</Badge>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Bảng hoá đơn (dòng chuẩn 52px / gọn 40px, bấm dòng mở ngăn 560px, thanh hành động nổi) */}
      <InvoiceTable
        invoices={monthInvoices}
        selectedMonthLabel={selectedMonth === 'ALL' ? 'tat-ca' : selectedMonth}
        recentlyAddedIds={recentlyAddedIds}
        onEdit={(inv) => {
          setEditingInvoice(inv);
          setDrawerOpen(true);
        }}
        onDelete={handleDeleteWithUndo}
        onBulkChangeMonth={bulkChangeMonth}
        onRequestUpload={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Toast Hoàn tác xoá dòng (6 giây) */}
      <AnimatePresence>
        {undoToast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-[80px] lg:bottom-6 right-4 lg:right-6 z-50 rounded-[12px] border border-white/15 bg-sidebar-bg text-sidebar-fg px-4 py-3 shadow-[0_16px_36px_-8px_rgb(20_33_28/0.45)] flex items-center gap-3 text-[13px]"
          >
            <span>{undoToast.message}</span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-ledger-solid hover:bg-ledger-hover text-[#FFFDF8] font-semibold cursor-pointer transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" strokeWidth={2} />
              Hoàn tác
            </button>
            <button
              type="button"
              onClick={() => {
                if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                setUndoToast(null);
              }}
              aria-label="Đóng thông báo"
              className="p-1 rounded text-sidebar-fg/65 hover:text-sidebar-fg cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lớp phủ nhận file toàn màn hình khi kéo PDF vào bất kỳ đâu (viền nét đứt chạy 1s + icon nhấc -6px) */}
      {pageDragging && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-[75] bg-[#0B120F]/60 backdrop-blur-[2px] flex items-center justify-center p-6 pointer-events-none"
        >
          <div className="relative w-full max-w-lg rounded-[16px] bg-surface p-10 text-center shadow-2xl">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full rounded-[16px]"
              preserveAspectRatio="none"
            >
              <rect
                x="2"
                y="2"
                width="calc(100% - 4px)"
                height="calc(100% - 4px)"
                rx="14"
                ry="14"
                fill="none"
                stroke="#0F5C45"
                strokeWidth="2.5"
                strokeDasharray="10 6"
                className="animate-dash-march"
              />
            </svg>
            <motion.div
              initial={prefersReduced ? { y: 0 } : { y: 0 }}
              animate={prefersReduced ? { y: 0 } : { y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-14 h-14 mx-auto rounded-[12px] bg-ledger-solid text-[#FFFDF8] flex items-center justify-center mb-4"
            >
              <FileUp className="w-7 h-7" strokeWidth={1.9} />
            </motion.div>
            <p className="text-[18px] font-semibold text-ink">Thả file PDF hoá đơn vào đây</p>
            <p className="app-subtext mt-1.5">
              Hệ thống sẽ tự đọc từng trang, tách hoá đơn và xếp kỳ theo ngày lập hoá đơn.
            </p>
          </div>
        </div>
      )}

      {/* PDF Import Review Modal */}
      <PdfImportReviewModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        drafts={reviewDrafts}
        files={reviewFiles}
        onChangeDrafts={setReviewDrafts}
        onConfirmSave={handleConfirmImport}
      />

      {/* Ngăn chi tiết rộng 560px: ảnh PDF bên trái, trường sửa bên phải */}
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
        <div className="h-64 rounded-[12px] border border-line bg-surface animate-pulse" />
      }
    >
      <InvoicesPageInner />
    </Suspense>
  );
}
