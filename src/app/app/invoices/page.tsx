'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Crown,
  FileUp,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { DraftInvoice, Invoice } from '@/types/invoice';
import { extractPagesFromPdf } from '@/lib/pdf/extractor';
import { parsePagesIntoDraftInvoices } from '@/lib/pdf/invoice-parser';
import { PdfDropzone } from '@/components/invoices/PdfDropzone';
import { PdfImportReviewModal } from '@/components/invoices/PdfImportReviewModal';
import { InvoiceTable } from '@/components/invoices/InvoiceTable';
import { InvoiceFormDrawer } from '@/components/invoices/InvoiceFormDrawer';
import {
  UpgradeModal,
  type UpgradeReason,
} from '@/components/billing/UpgradeModal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { PageHeader } from '@/components/layout/PageHeader';
import { GuestPreviewOverlay } from '@/components/preview/GuestPreviewOverlay';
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
    authenticated,
    plan,
    invoices,
    selectedMonth,
    setSelectedMonth,
    addInvoices,
    updateInvoice,
    deleteInvoices,
    bulkChangeMonth,
    openGuestPrompt,
  } = useAppData();

  const prefersReduced = useReducedMotion();
  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [batchSaveError, setBatchSaveError] = useState<string | null>(null);
  const [isSavingDrawer, setIsSavingDrawer] = useState(false);
  const [drawerServerError, setDrawerServerError] = useState<string | null>(null);
  const [progressText, setProgressText] = useState('');
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [recentlyAddedIds, setRecentlyAddedIds] = useState<Set<string>>(new Set());

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDrafts, setReviewDrafts] = useState<DraftInvoice[]>([]);
  const [reviewFiles, setReviewFiles] = useState<File[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    reason: UpgradeReason;
  }>({ open: false, reason: 'quota_invoices' });

  const [pageDragging, setPageDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const remainingQuota: number | null = useMemo(() => {
    if (!authenticated || plan.isPro || plan.invoicesLimit === null) return null;
    if (!plan.freeGranted) return 0;
    return Math.max(0, plan.invoicesLimit - plan.invoicesUsed);
  }, [authenticated, plan]);

  useEffect(() => {
    if (!hydrated || !focusInvoiceId) return;
    const found = invoices.find((inv) => inv.id === focusInvoiceId);
    if (found) {
      setEditingInvoice(found);
      setDrawerServerError(null);
      setDrawerOpen(true);
      router.replace('/app/invoices', { scroll: false });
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
      if (!authenticated) {
        openGuestPrompt('Tải lên hoá đơn PDF');
        return;
      }
      setUploadError(null);
      setStatusBanner(null);
      setBatchSaveError(null);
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
    [invoices, authenticated, openGuestPrompt]
  );

  useEffect(() => {
    const isFileDrag = (e: DragEvent) =>
      Boolean(e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files'));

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

  const handleConfirmImport = async (selectedDrafts: DraftInvoice[]) => {
    setBatchSaveError(null);
    setIsSavingBatch(true);
    try {
      const beforeIds = new Set(invoices.map((i) => i.id));
      const res = await addInvoices(
        selectedDrafts.map((d) => ({
          invoiceNumber: d.invoiceNumber.trim(),
          invoiceSymbol: d.invoiceSymbol.trim() || undefined,
          sellerTaxCode: d.sellerTaxCode?.trim() || undefined,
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
          isManual: false,
        }))
      );

      if (!res.ok) {
        if (res.code === 'QUOTA_INVOICES') {
          setUpgradeModal({ open: true, reason: 'quota_invoices' });
        } else if (res.code === 'QUOTA_DEVICE') {
          setUpgradeModal({ open: true, reason: 'quota_device' });
        }
        setBatchSaveError(res.error);
        return;
      }

      setReviewOpen(false);
      setReviewDrafts([]);
      setReviewFiles([]);

      const uniqueMonths = Array.from(
        new Set(selectedDrafts.map((inv) => inv.accountingMonth))
      ).sort();
      const targetYm = uniqueMonths[uniqueMonths.length - 1];
      if (targetYm && selectedMonth !== 'ALL' && !uniqueMonths.includes(selectedMonth)) {
        setSelectedMonth(targetYm);
      }

      const periodText =
        uniqueMonths.length === 1
          ? formatAccountingMonth(uniqueMonths[0])
          : uniqueMonths.map(formatAccountingMonth).join(', ');

      if (res.data.addedCount > 0) {
        const dupNote =
          res.data.skippedDuplicates > 0
            ? ` (bỏ qua ${res.data.skippedDuplicates} hoá đơn trùng, không trừ lượt)`
            : '';
        setStatusBanner(
          `Đã lưu thành công ${res.data.addedCount} hoá đơn vào ${periodText}${dupNote}.`
        );
        setRecentlyAddedIds(beforeIds);
        setTimeout(() => setRecentlyAddedIds(new Set()), 1500);
      } else {
        setStatusBanner('Tất cả hoá đơn đã chọn đều trùng với sổ hiện tại (không trừ lượt).');
      }
    } finally {
      setIsSavingBatch(false);
    }
  };

  const handleDeleteInvoices = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      setUploadError(null);
      const res = await deleteInvoices(ids);
      if (!res.ok) {
        setUploadError(res.error);
        return;
      }
      setStatusBanner(
        ids.length === 1
          ? 'Đã xoá 1 hoá đơn khỏi tài khoản (lưu ý: xoá không hoàn lượt gói Free).'
          : `Đã xoá ${ids.length} hoá đơn khỏi tài khoản (lưu ý: xoá không hoàn lượt gói Free).`
      );
    },
    [deleteInvoices]
  );

  const handleBulkChangeMonth = useCallback(
    async (ids: string[], targetMonth: string) => {
      setUploadError(null);
      const res = await bulkChangeMonth(ids, targetMonth);
      if (!res.ok) {
        setUploadError(res.error);
        return;
      }
      setStatusBanner(
        `Đã chuyển ${ids.length} hoá đơn sang ${formatAccountingMonth(targetMonth)}.`
      );
    },
    [bulkChangeMonth]
  );

  const handleSaveDrawer = async (
    data: {
      invoiceNumber: string;
      invoiceSymbol?: string;
      sellerTaxCode?: string;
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
      isManual?: boolean;
    },
    editingId?: string
  ): Promise<boolean> => {
    setDrawerServerError(null);
    setIsSavingDrawer(true);
    try {
      if (editingId) {
        const res = await updateInvoice(editingId, data);
        if (!res.ok) {
          setDrawerServerError(res.error);
          return false;
        }
        setStatusBanner(`Đã cập nhật hoá đơn số ${data.invoiceNumber}.`);
        return true;
      } else {
        const res = await addInvoices([{ ...data, isManual: true }]);
        if (!res.ok) {
          if (res.code === 'QUOTA_INVOICES') {
            setUpgradeModal({ open: true, reason: 'quota_invoices' });
          } else if (res.code === 'QUOTA_DEVICE') {
            setUpgradeModal({ open: true, reason: 'quota_device' });
          }
          setDrawerServerError(res.error);
          return false;
        }
        if (res.data.addedCount === 0) {
          setDrawerServerError('Số hoá đơn này đã tồn tại trong tài khoản của bạn.');
          return false;
        }
        setStatusBanner(`Đã thêm hoá đơn số ${data.invoiceNumber}.`);
        return true;
      }
    } finally {
      setIsSavingDrawer(false);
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
              if (!authenticated) {
                openGuestPrompt('Nhập hoá đơn thủ công');
                return;
              }
              setEditingInvoice(null);
              setDrawerServerError(null);
              setDrawerOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.85} />
            Nhập thủ công
          </Button>
        }
      />

      {/* Thông báo hạn mức Free trước khi tải PDF (mục 5) */}
      {authenticated && !plan.isPro && (
        <div
          className={
            remainingQuota === 0
              ? 'p-3.5 rounded-[12px] border border-amber-border bg-amber-soft flex flex-wrap items-center justify-between gap-3 text-[13px]'
              : 'px-4 py-2.5 rounded-[12px] border border-line bg-surface flex flex-wrap items-center justify-between gap-3 text-[13px]'
          }
        >
          <div className="flex items-center gap-2 text-ink">
            {!plan.freeGranted ? (
              <>
                <AlertTriangle className="w-4 h-4 text-amber shrink-0" strokeWidth={2} />
                <span>
                  Thiết bị này đã hết 3 suất dùng miễn phí. Bạn có thể nâng cấp Pro để thêm hoá
                  đơn không giới hạn.
                </span>
              </>
            ) : remainingQuota === 0 ? (
              <>
                <AlertTriangle className="w-4 h-4 text-amber shrink-0" strokeWidth={2} />
                <span>
                  Bạn đã dùng hết{' '}
                  <strong className="font-mono">
                    {plan.invoicesUsed}/{plan.invoicesLimit ?? '∞'}
                  </strong>{' '}
                  lượt hoá đơn trọn đời của gói Free. Bạn vẫn xem, xuất và xoá hoá đơn cũ bình
                  thường.
                </span>
              </>
            ) : (
              <span>
                Gói Free còn{' '}
                <strong className="font-mono text-ledger">
                  {remainingQuota ?? '∞'}/{plan.invoicesLimit ?? '∞'}
                </strong>{' '}
                lượt lưu hoá đơn.
              </span>
            )}
          </div>
          <Link href="/pricing" className="shrink-0">
            <Button variant={remainingQuota === 0 ? 'primary' : 'secondary'} size="sm">
              <Crown className="w-3.5 h-3.5" strokeWidth={1.9} />
              Nâng cấp Pro
            </Button>
          </Link>
        </div>
      )}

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

      <div className={shouldHighlightUpload ? 'ring-2 ring-ledger/40 rounded-[12px]' : ''}>
        <PdfDropzone
          onFilesSelected={handleFilesSelected}
          isProcessing={isProcessingPdf}
          progressText={progressText}
          compact={hasExistingInvoices}
        />
      </div>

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

      {!authenticated ? (
        <GuestPreviewOverlay>
          <InvoiceTable
            invoices={monthInvoices}
            selectedMonthLabel={selectedMonth === 'ALL' ? 'tat-ca' : selectedMonth}
            recentlyAddedIds={recentlyAddedIds}
            onEdit={() => openGuestPrompt('Chỉnh sửa thông tin hoá đơn')}
            onDelete={() => openGuestPrompt('Xoá hoá đơn')}
            onBulkChangeMonth={() => openGuestPrompt('Đổi kỳ hạch toán hoá đơn')}
            onRequestUpload={() => openGuestPrompt('Tải lên hoá đơn PDF')}
          />
        </GuestPreviewOverlay>
      ) : (
        <InvoiceTable
          invoices={monthInvoices}
          selectedMonthLabel={selectedMonth === 'ALL' ? 'tat-ca' : selectedMonth}
          recentlyAddedIds={recentlyAddedIds}
          onEdit={(inv) => {
            setEditingInvoice(inv);
            setDrawerServerError(null);
            setDrawerOpen(true);
          }}
          onDelete={(ids) => void handleDeleteInvoices(ids)}
          onBulkChangeMonth={(ids, target) => void handleBulkChangeMonth(ids, target)}
          onRequestUpload={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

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
              PDF được đọc ngay trên trình duyệt, chỉ gửi trường đã bóc tách lên máy chủ.
            </p>
          </div>
        </div>
      )}

      <PdfImportReviewModal
        open={reviewOpen}
        onClose={() => {
          if (!isSavingBatch) setReviewOpen(false);
        }}
        drafts={reviewDrafts}
        files={reviewFiles}
        remainingQuota={remainingQuota}
        isSaving={isSavingBatch}
        saveError={batchSaveError}
        onChangeDrafts={setReviewDrafts}
        onConfirmSave={(selected) => void handleConfirmImport(selected)}
      />

      <InvoiceFormDrawer
        open={drawerOpen}
        onClose={() => {
          if (!isSavingDrawer) setDrawerOpen(false);
        }}
        editingInvoice={editingInvoice}
        defaultMonth={selectedMonth}
        lockIdentityFields={!plan.isPro}
        isSaving={isSavingDrawer}
        serverError={drawerServerError}
        onSave={handleSaveDrawer}
      />

      <UpgradeModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal((prev) => ({ ...prev, open: false }))}
        reason={upgradeModal.reason}
        plan={plan}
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
