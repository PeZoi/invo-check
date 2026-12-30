'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Eye, Layers, Loader2, Trash2 } from 'lucide-react';
import type { DraftInvoice } from '@/types/invoice';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PdfPagePreview } from './PdfPagePreview';
import {
  deriveAccountingMonth,
  formatAccountingMonth,
  formatCurrency,
  isValidAccountingMonth,
  parseVietnameseAmount,
  toAccountingMonthFromInvoiceDate,
  truncateMiddleFileName,
} from '@/lib/utils/format';

interface PdfImportReviewModalProps {
  open: boolean;
  onClose: () => void;
  drafts: DraftInvoice[];
  files: File[];
  remainingQuota?: number | null;
  isSaving?: boolean;
  saveError?: string | null;
  onChangeDrafts: (next: DraftInvoice[]) => void;
  onConfirmSave: (selectedDrafts: DraftInvoice[]) => void;
}

export function PdfImportReviewModal({
  open,
  onClose,
  drafts,
  files,
  remainingQuota = null,
  isSaving = false,
  saveError = null,
  onChangeDrafts,
  onConfirmSave,
}: PdfImportReviewModalProps) {
  const [previewDraftId, setPreviewDraftId] = useState<string | null>(null);
  const [batchMonth, setBatchMonth] = useState<string>(
    () => drafts[0]?.accountingMonth || deriveAccountingMonth(drafts[0]?.invoiceDate, drafts[0]?.addedAt)
  );

  // Khi mở modal sau khi upload: mặc định mở luôn PDF và active hoá đơn đầu tiên
  useEffect(() => {
    if (!open) return;
    if (drafts.length > 0) {
      const firstWithFile = drafts.find((d) => Boolean(files[d.fileIndex]));
      setPreviewDraftId(firstWithFile ? firstWithFile.tempId : null);
      setBatchMonth(
        drafts[0].accountingMonth ||
          deriveAccountingMonth(drafts[0].invoiceDate, drafts[0].addedAt)
      );
    } else {
      setPreviewDraftId(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedDrafts = useMemo(() => drafts.filter((d) => d.selected), [drafts]);
  const duplicateDrafts = useMemo(() => drafts.filter((d) => d.isDuplicate), [drafts]);
  const totalSelectedAmount = useMemo(
    () => selectedDrafts.reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0),
    [selectedDrafts]
  );

  const previewDraft = useMemo(
    () => drafts.find((d) => d.tempId === previewDraftId) || null,
    [drafts, previewDraftId]
  );

  const updateField = <K extends keyof DraftInvoice>(
    tempId: string,
    field: K,
    value: DraftInvoice[K]
  ) => {
    onChangeDrafts(
      drafts.map((item) => {
        if (item.tempId !== tempId) return item;
        const updated = { ...item, [field]: value };
        // Cập nhật lại cảnh báo cơ bản khi người dùng sửa
        const nextWarnings = item.warnings.filter(
          (w) =>
            !w.includes('số hoá đơn (cần') &&
            !w.includes('tên người mua') &&
            !w.includes('tổng tiền thanh toán')
        );
        if (!updated.invoiceNumber.trim()) nextWarnings.push('Không tìm thấy số hoá đơn (cần nhập tay)');
        if (!updated.buyerName.trim()) nextWarnings.push('Không tìm thấy tên người mua / đơn vị');
        if (!updated.totalAmount || updated.totalAmount <= 0) {
          nextWarnings.push('Chưa đọc được tổng tiền thanh toán');
        }
        updated.warnings = nextWarnings;
        updated.confidence =
          !updated.invoiceNumber.trim() || updated.totalAmount <= 0
            ? 'low'
            : nextWarnings.length > 0
              ? 'medium'
              : 'high';
        return updated;
      })
    );
  };

  const handleApplyBatchMonth = () => {
    if (!isValidAccountingMonth(batchMonth)) return;
    onChangeDrafts(drafts.map((item) => ({ ...item, accountingMonth: batchMonth })));
  };

  const handleResetMonthsFromInvoiceDate = () => {
    onChangeDrafts(
      drafts.map((item) => ({
        ...item,
        accountingMonth: deriveAccountingMonth(item.invoiceDate, item.addedAt),
      }))
    );
  };

  const handleChangeInvoiceDate = (tempId: string, nextDate: string) => {
    onChangeDrafts(
      drafts.map((item) => {
        if (item.tempId !== tempId) return item;
        const prevDerived = deriveAccountingMonth(item.invoiceDate, item.addedAt);
        const nextDerived = toAccountingMonthFromInvoiceDate(nextDate);
        const shouldSyncMonth = nextDerived !== null && item.accountingMonth === prevDerived;
        return {
          ...item,
          invoiceDate: nextDate || undefined,
          accountingMonth: shouldSyncMonth ? nextDerived : item.accountingMonth,
        };
      })
    );
  };

  const handleRemoveDraft = (tempId: string) => {
    const remaining = drafts.filter((item) => item.tempId !== tempId);
    if (previewDraftId === tempId) {
      const nextPreview = remaining.find((d) => Boolean(files[d.fileIndex]));
      setPreviewDraftId(nextPreview ? nextPreview.tempId : null);
    }
    onChangeDrafts(remaining);
  };

  const handleRemoveAllDuplicates = () => {
    const remaining = drafts.filter((item) => !item.isDuplicate);
    if (previewDraftId && !remaining.some((r) => r.tempId === previewDraftId)) {
      const nextPreview = remaining.find((d) => Boolean(files[d.fileIndex]));
      setPreviewDraftId(nextPreview ? nextPreview.tempId : null);
    }
    onChangeDrafts(remaining);
  };

  const exceedsQuota =
    remainingQuota !== null && selectedDrafts.length > remainingQuota;

  const handleTrimToRemainingQuota = () => {
    if (remainingQuota === null) return;
    let kept = 0;
    onChangeDrafts(
      drafts.map((item) => {
        if (!item.selected) return item;
        if (kept < remainingQuota) {
          kept++;
          return item;
        }
        return { ...item, selected: false };
      })
    );
  };

  const canSave =
    !isSaving &&
    !exceedsQuota &&
    selectedDrafts.length > 0 &&
    selectedDrafts.every((d) => d.invoiceNumber.trim().length > 0 && d.totalAmount > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Xác nhận hoá đơn trích xuất từ PDF (${drafts.length} hoá đơn)`}
      subtitle="Kiểm tra nhanh số hoá đơn, tên người mua, tổng tiền và mốc ngày giờ trước khi lưu lên tài khoản."
      maxWidthClass={previewDraft ? 'max-w-[95vw]' : 'max-w-6xl'}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
            <span>
              Đã chọn: <strong className="font-mono text-ink">{selectedDrafts.length}</strong> /{' '}
              <span className="font-mono">{drafts.length}</span> hoá đơn
            </span>
            {remainingQuota !== null && (
              <>
                <span className="text-line-strong">|</span>
                <span className={exceedsQuota ? 'text-stamp font-semibold' : 'text-muted'}>
                  Còn lại: <strong className="font-mono">{remainingQuota}</strong> lượt Free
                </span>
              </>
            )}
            <span className="text-line-strong">|</span>
            <span>
              Tổng cộng:{' '}
              <strong className="font-mono tabular-nums text-ink">
                {formatCurrency(totalSelectedAmount)}
              </strong>
            </span>
            {!canSave && !isSaving && !exceedsQuota && selectedDrafts.length > 0 && (
              <span className="text-amber font-medium">
                (Vui lòng điền đủ Số hoá đơn và Tổng tiền &gt; 0 cho các dòng đã chọn)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              Huỷ bỏ
            </Button>
            <Button
              variant="primary"
              disabled={!canSave}
              onClick={() => onConfirmSave(selectedDrafts)}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                `Lưu ${selectedDrafts.length} hoá đơn`
              )}
            </Button>
          </div>
        </>
      }
    >
      {/* Lỗi từ máy chủ (ví dụ INVOICE_CLAIMED / QUOTA_INVOICES) */}
      {saveError && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-[12px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp"
        >
          {saveError}
        </div>
      )}

      {/* Cảnh báo vượt hạn mức Free: cho chọn hoá đơn nào được lưu */}
      {exceedsQuota && remainingQuota !== null && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-[12px] border border-amber-border bg-amber-soft flex flex-wrap items-center justify-between gap-3 text-[13px]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber shrink-0 mt-0.5" strokeWidth={2} />
            <div>
              <div className="font-semibold text-ink">
                Bạn đang chọn <span className="font-mono">{selectedDrafts.length}</span> hoá đơn
                nhưng chỉ còn <span className="font-mono text-amber">{remainingQuota}</span> lượt
                miễn phí
              </div>
              <p className="text-[12px] text-ink/85 mt-0.5">
                {remainingQuota > 0
                  ? 'Hãy bỏ tick bớt hoá đơn để chọn những tờ cần lưu, hoặc nâng cấp gói Pro không giới hạn.'
                  : 'Tài khoản Free đã hết lượt lưu hoá đơn mới. Bạn vẫn xem, xuất và xoá hoá đơn cũ bình thường.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {remainingQuota > 0 && (
              <Button variant="secondary" size="sm" onClick={handleTrimToRemainingQuota}>
                Giữ {remainingQuota} HĐ đầu tiên
              </Button>
            )}
            <Link href="/pricing">
              <Button variant="primary" size="sm">
                Xem gói Pro
              </Button>
            </Link>
          </div>
        </div>
      )}
      {/* Cảnh báo hoá đơn trùng số nổi bật để tránh cộng doanh số hai lần */}
      {duplicateDrafts.length > 0 && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-[12px] border border-stamp-border bg-stamp-soft flex flex-wrap items-center justify-between gap-3 text-[13px] text-stamp"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} />
            <div>
              <div className="font-semibold">
                Phát hiện <span className="font-mono">{duplicateDrafts.length}</span> hoá đơn trùng
                số
              </div>
              <p className="text-[12px] text-ink/85 mt-0.5">
                Hệ thống đã tự động bỏ chọn các dòng trùng để tránh cộng doanh số hai lần. Bạn có thể
                xoá nhanh hoặc tick chọn lại nếu thực sự muốn lưu.
              </p>
            </div>
          </div>
          <Button variant="danger" size="sm" onClick={handleRemoveAllDuplicates}>
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
            Bỏ {duplicateDrafts.length} dòng trùng
          </Button>
        </div>
      )}

      {/* Thanh đặt kỳ hoá đơn chung cho cả đợt */}
      <div className="mb-4 p-3.5 rounded-[12px] border border-line bg-paper flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-muted">
          <strong className="text-ink">Kỳ hoá đơn mặc định theo ngày lập trên hoá đơn:</strong>{' '}
          Nếu PDF không ghi ngày lập, hệ thống dùng ngày tải lên. Bạn có thể sửa kỳ riêng từng dòng
          hoặc đặt chung cho cả đợt.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={batchMonth}
            onChange={(e) => setBatchMonth(e.target.value)}
            aria-label="Kỳ hoá đơn áp dụng hàng loạt"
            className="h-9 sm:h-8 rounded-[8px] border border-line-strong bg-surface px-2.5 text-[13px] font-mono text-ink focus:outline-none focus:border-ledger"
          />
          <Button variant="secondary" size="sm" onClick={handleApplyBatchMonth}>
            Áp dụng tất cả
          </Button>
          <Button variant="ghost" size="sm" onClick={handleResetMonthsFromInvoiceDate}>
            Theo ngày lập HĐ
          </Button>
        </div>
      </div>

      <div className={previewDraft ? 'grid grid-cols-1 xl:grid-cols-12 gap-4' : ''}>
        {/* Bảng danh sách hoá đơn vừa tách */}
        <div className={previewDraft ? 'xl:col-span-7 overflow-x-auto' : 'overflow-x-auto'}>
          <div className="border border-line rounded-[12px] overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-paper border-b border-line app-col-head">
                  <th className="py-2.5 px-2.5 w-8 text-center">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả"
                      checked={drafts.length > 0 && drafts.every((d) => d.selected)}
                      onChange={(e) =>
                        onChangeDrafts(drafts.map((d) => ({ ...d, selected: e.target.checked })))
                      }
                      className="rounded border-line-strong accent-ledger cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-2.5 w-40">Nguồn &amp; Trang</th>
                  <th className="py-2.5 px-2.5 w-32">Số hoá đơn</th>
                  <th className="py-2.5 px-2.5 min-w-[200px]">Tên người mua</th>
                  <th className="py-2.5 px-2.5 w-32 text-right">Trước VAT</th>
                  <th className="py-2.5 px-2.5 w-36 text-right">Tổng sau VAT</th>
                  <th className="py-2.5 px-2.5 w-44">Ngày HĐ &amp; Kỳ</th>
                  <th className="py-2.5 px-2.5 w-20 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {drafts.map((draft) => {
                  const hasWarning = draft.warnings.length > 0;
                  const isMultiPage = draft.sourcePages.length > 1;
                  const isPreviewing = previewDraftId === draft.tempId;

                  return (
                    <tr
                      key={draft.tempId}
                      onClick={() => {
                        if (files[draft.fileIndex] && previewDraftId !== draft.tempId) {
                          setPreviewDraftId(draft.tempId);
                        }
                      }}
                      className={`transition-colors ${
                        isPreviewing
                          ? 'bg-ledger-soft/65'
                          : draft.isDuplicate
                            ? 'bg-stamp-soft/55 hover:bg-stamp-soft/75'
                            : hasWarning
                              ? 'bg-amber-soft/45 hover:bg-amber-soft/65'
                              : 'hover:bg-paper/70'
                      }`}
                    >
                      <td
                        className="py-2.5 px-2.5 text-center align-top pt-3.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={draft.selected}
                          onChange={(e) => updateField(draft.tempId, 'selected', e.target.checked)}
                          className="rounded border-line-strong accent-ledger cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2.5 align-top">
                        <div
                          className="font-mono text-ink whitespace-nowrap"
                          title={draft.sourceFileName}
                        >
                          {truncateMiddleFileName(draft.sourceFileName, 20)}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {draft.isDuplicate && (
                            <Badge tone="danger">
                              {draft.duplicateScope === 'in_batch'
                                ? 'Trùng trong đợt tải'
                                : 'Trùng số đã lưu'}
                            </Badge>
                          )}
                          <Badge tone={isMultiPage ? 'brand' : 'neutral'}>
                            {isMultiPage && <Layers className="w-3 h-3" />}
                            {isMultiPage
                              ? `Trang ${draft.sourcePages[0]}–${draft.sourcePages[draft.sourcePages.length - 1]}`
                              : `Trang ${draft.sourcePages[0] || 1}`}
                          </Badge>
                          {draft.confidence === 'high' ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-ledger"
                              aria-label="Đọc rõ"
                            />
                          ) : (
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-amber"
                              aria-label="Cần kiểm tra"
                            />
                          )}
                        </div>
                        {hasWarning && (
                          <ul className="mt-1.5 space-y-0.5">
                            {draft.warnings.map((w, idx) => (
                              <li key={idx} className="text-[11px] text-amber leading-tight">
                                • {w}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 align-top">
                        <input
                          type="text"
                          value={draft.invoiceNumber}
                          onChange={(e) =>
                            updateField(draft.tempId, 'invoiceNumber', e.target.value)
                          }
                          placeholder="00009395"
                          className={`w-full h-8 rounded-[6px] border px-2 font-mono text-xs tabular-nums text-ink focus:outline-none focus:border-ledger ${
                            !draft.invoiceNumber.trim()
                              ? 'border-stamp bg-stamp-soft/40'
                              : 'border-line-strong bg-surface'
                          }`}
                        />
                        {draft.invoiceSymbol && (
                          <div className="text-[11px] text-muted mt-1 font-mono">
                            KH: {draft.invoiceSymbol}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 align-top">
                        <input
                          type="text"
                          value={draft.buyerName}
                          onChange={(e) => updateField(draft.tempId, 'buyerName', e.target.value)}
                          placeholder="Tên công ty / người mua"
                          className="w-full h-8 rounded-[6px] border border-line-strong bg-surface text-ink px-2 text-xs focus:outline-none focus:border-ledger"
                        />
                        {draft.buyerTaxCode && (
                          <div className="text-[11px] text-muted mt-1 font-mono">
                            MST: {draft.buyerTaxCode}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 align-top">
                        <input
                          type="text"
                          value={draft.preTaxAmount ?? ''}
                          onChange={(e) => {
                            const parsed = parseVietnameseAmount(e.target.value);
                            updateField(draft.tempId, 'preTaxAmount', parsed ?? undefined);
                          }}
                          placeholder="Tuỳ chọn"
                          className="w-full h-8 rounded-[6px] border border-line-strong bg-surface text-ink px-2 text-right font-mono tabular-nums text-xs focus:outline-none focus:border-ledger"
                        />
                        <div className="text-[11px] text-muted text-right mt-1 font-mono tabular-nums">
                          {draft.preTaxAmount !== undefined
                            ? formatCurrency(draft.preTaxAmount)
                            : '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 align-top">
                        <input
                          type="text"
                          value={draft.totalAmount || ''}
                          onChange={(e) => {
                            const parsed = parseVietnameseAmount(e.target.value);
                            updateField(draft.tempId, 'totalAmount', parsed ?? 0);
                          }}
                          placeholder="0"
                          className={`w-full h-8 rounded-[6px] border px-2 text-right font-mono tabular-nums text-xs font-medium text-ink focus:outline-none focus:border-ledger ${
                            draft.totalAmount <= 0
                              ? 'border-stamp bg-stamp-soft/40'
                              : 'border-line-strong bg-surface'
                          }`}
                        />
                        <div className="text-[11px] text-muted text-right mt-1 font-mono tabular-nums">
                          {formatCurrency(draft.totalAmount)}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 align-top space-y-1.5">
                        <input
                          type="date"
                          aria-label="Ngày lập hoá đơn"
                          value={draft.invoiceDate || ''}
                          onChange={(e) => handleChangeInvoiceDate(draft.tempId, e.target.value)}
                          className="w-full h-7 rounded-[6px] border border-line-strong bg-surface text-ink px-1.5 font-mono text-[11px] focus:outline-none focus:border-ledger"
                        />
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-muted shrink-0">Kỳ:</span>
                          <input
                            type="month"
                            aria-label="Kỳ hoá đơn"
                            value={draft.accountingMonth}
                            onChange={(e) => {
                              if (isValidAccountingMonth(e.target.value)) {
                                updateField(draft.tempId, 'accountingMonth', e.target.value);
                              }
                            }}
                            className="w-full h-7 rounded-[6px] border border-line-strong bg-surface text-ink px-1.5 font-mono text-[11px] font-medium focus:outline-none focus:border-ledger"
                          />
                        </div>
                        <div className="text-[10px] text-muted">
                          {draft.invoiceDate
                            ? formatAccountingMonth(draft.accountingMonth)
                            : `${formatAccountingMonth(draft.accountingMonth)} (theo ngày thêm)`}
                        </div>
                      </td>
                      <td
                        className="py-2.5 px-2.5 align-top text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {files[draft.fileIndex] && (
                            <button
                              type="button"
                              title={isPreviewing ? 'Đóng xem trước PDF' : 'Xem trang PDF gốc'}
                              aria-pressed={isPreviewing}
                              onClick={() =>
                                setPreviewDraftId(isPreviewing ? null : draft.tempId)
                              }
                              className={`p-1.5 rounded-[8px] border cursor-pointer transition-colors ${
                                isPreviewing
                                  ? 'bg-ledger-solid text-[#FFFDF8] border-ledger-solid'
                                  : 'bg-surface text-muted border-line-strong hover:bg-paper hover:text-ink'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" strokeWidth={1.85} />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Bỏ dòng này"
                            onClick={() => handleRemoveDraft(draft.tempId)}
                            className="p-1.5 rounded-[8px] border border-line-strong bg-surface text-muted hover:text-stamp hover:border-stamp-border hover:bg-stamp-soft cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cột xem trước trang PDF gốc khi người dùng bấm icon Eye */}
        {previewDraft && files[previewDraft.fileIndex] && (
          <div className="xl:col-span-5 h-[560px]">
            <PdfPagePreview
              file={files[previewDraft.fileIndex]}
              pages={previewDraft.sourcePages}
              onClose={() => setPreviewDraftId(null)}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
