'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Layers, Trash2 } from 'lucide-react';
import type { DraftInvoice } from '@/types/invoice';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PdfPagePreview } from './PdfPagePreview';
import {
  formatAccountingMonth,
  formatCurrency,
  fromDateTimeLocalValue,
  parseVietnameseAmount,
  toAccountingMonth,
  toDateTimeLocalValue,
} from '@/lib/utils/format';

interface PdfImportReviewModalProps {
  open: boolean;
  onClose: () => void;
  drafts: DraftInvoice[];
  files: File[];
  onChangeDrafts: (next: DraftInvoice[]) => void;
  onConfirmSave: (selectedDrafts: DraftInvoice[]) => void;
}

export function PdfImportReviewModal({
  open,
  onClose,
  drafts,
  files,
  onChangeDrafts,
  onConfirmSave,
}: PdfImportReviewModalProps) {
  const [previewDraftId, setPreviewDraftId] = useState<string | null>(null);
  const [batchDateTime, setBatchDateTime] = useState<string>(() =>
    toDateTimeLocalValue(drafts[0]?.addedAt || new Date().toISOString())
  );

  const selectedDrafts = useMemo(() => drafts.filter((d) => d.selected), [drafts]);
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

  const handleApplyBatchDateTime = () => {
    if (!batchDateTime) return;
    const iso = fromDateTimeLocalValue(batchDateTime);
    onChangeDrafts(drafts.map((item) => ({ ...item, addedAt: iso })));
  };

  const handleRemoveDraft = (tempId: string) => {
    if (previewDraftId === tempId) setPreviewDraftId(null);
    onChangeDrafts(drafts.filter((item) => item.tempId !== tempId));
  };

  const canSave =
    selectedDrafts.length > 0 &&
    selectedDrafts.every((d) => d.invoiceNumber.trim().length > 0 && d.totalAmount > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Xác nhận hoá đơn trích xuất từ PDF (${drafts.length} hoá đơn)`}
      subtitle="Kiểm tra nhanh số hoá đơn, tên người mua, tổng tiền và mốc ngày giờ trước khi lưu vào hệ thống."
      maxWidthClass={previewDraft ? 'max-w-[95vw]' : 'max-w-6xl'}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>
              Đã chọn: <strong className="text-slate-900">{selectedDrafts.length}</strong> /{' '}
              {drafts.length} hoá đơn
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Tổng cộng:{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {formatCurrency(totalSelectedAmount)}
              </strong>
            </span>
            {!canSave && selectedDrafts.length > 0 && (
              <span className="text-amber-700 font-medium">
                (Vui lòng điền đủ Số hoá đơn và Tổng tiền &gt; 0 cho các dòng đã chọn)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Huỷ bỏ
            </Button>
            <Button
              variant="primary"
              disabled={!canSave}
              onClick={() => onConfirmSave(selectedDrafts)}
            >
              Lưu {selectedDrafts.length} hoá đơn
            </Button>
          </div>
        </>
      }
    >
      {/* Thanh đặt mốc thời gian chung cho cả đợt */}
      <div className="mb-4 p-3.5 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#475467]">
          <strong className="text-[#101828]">Cột mốc thời gian thêm hoá đơn:</strong> Hoá đơn sẽ
          được tính vào tháng theo mốc ngày giờ này. Bạn có thể áp dụng chung hoặc sửa riêng từng
          dòng.
        </div>
        <div className="flex items-center gap-2">
          <input
            type="datetime-local"
            value={batchDateTime}
            onChange={(e) => setBatchDateTime(e.target.value)}
            className="h-8 rounded-lg border border-[#D3CCBE] bg-white px-2.5 text-xs font-mono text-[#101828] focus:outline-none focus:border-[#102A43]"
          />
          <Button variant="secondary" size="sm" onClick={handleApplyBatchDateTime}>
            Áp dụng tất cả
          </Button>
        </div>
      </div>

      <div className={previewDraft ? 'grid grid-cols-1 xl:grid-cols-12 gap-4' : ''}>
        {/* Bảng danh sách hoá đơn vừa tách */}
        <div className={previewDraft ? 'xl:col-span-7 overflow-x-auto' : 'overflow-x-auto'}>
          <div className="border border-[#E5E0D5] rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF9F5] border-b border-[#ECE8DF] text-[#475467]">
                  <th className="py-2.5 px-2.5 w-8 text-center">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả"
                      checked={drafts.length > 0 && drafts.every((d) => d.selected)}
                      onChange={(e) =>
                        onChangeDrafts(drafts.map((d) => ({ ...d, selected: e.target.checked })))
                      }
                      className="rounded border-slate-300 accent-[#0F3D5E] cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold w-36">Nguồn & Trang</th>
                  <th className="py-2.5 px-2.5 font-semibold w-32">Số hoá đơn</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[200px]">Tên người mua</th>
                  <th className="py-2.5 px-2.5 font-semibold w-36 text-right">Tiền hàng</th>
                  <th className="py-2.5 px-2.5 font-semibold w-36 text-right">Tổng thanh toán</th>
                  <th className="py-2.5 px-2.5 font-semibold w-44">Ngày giờ mốc</th>
                  <th className="py-2.5 px-2.5 font-semibold w-20 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {drafts.map((draft) => {
                  const hasWarning = draft.warnings.length > 0;
                  const isMultiPage = draft.sourcePages.length > 1;
                  const isPreviewing = previewDraftId === draft.tempId;

                  return (
                    <tr
                      key={draft.tempId}
                      className={
                        isPreviewing
                          ? 'bg-[#EDF4F8]/70'
                          : hasWarning
                            ? 'bg-amber-50/40'
                            : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 px-2.5 text-center align-top pt-3.5">
                        <input
                          type="checkbox"
                          checked={draft.selected}
                          onChange={(e) => updateField(draft.tempId, 'selected', e.target.checked)}
                          className="rounded border-slate-300 accent-[#0F3D5E] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2.5 align-top">
                        <div
                          className="font-medium text-slate-800 truncate max-w-[140px]"
                          title={draft.sourceFileName}
                        >
                          {draft.sourceFileName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          <Badge tone={isMultiPage ? 'brand' : 'neutral'}>
                            {isMultiPage && <Layers className="w-3 h-3" />}
                            {isMultiPage
                              ? `Trang ${draft.sourcePages[0]}–${draft.sourcePages[draft.sourcePages.length - 1]}`
                              : `Trang ${draft.sourcePages[0] || 1}`}
                          </Badge>
                          {draft.confidence === 'high' ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600"
                              aria-label="Đọc rõ"
                            />
                          ) : (
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-amber-600"
                              aria-label="Cần kiểm tra"
                            />
                          )}
                        </div>
                        {hasWarning && (
                          <ul className="mt-1.5 space-y-0.5">
                            {draft.warnings.map((w, idx) => (
                              <li key={idx} className="text-[11px] text-amber-800 leading-tight">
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
                          className={`w-full h-8 rounded border px-2 font-mono text-xs tabular-nums focus:outline-none focus:border-[#0F3D5E] ${
                            !draft.invoiceNumber.trim()
                              ? 'border-red-400 bg-red-50/40'
                              : 'border-slate-300 bg-white'
                          }`}
                        />
                        {draft.invoiceSymbol && (
                          <div className="text-[11px] text-slate-500 mt-1 font-mono">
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
                          className="w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs focus:outline-none focus:border-[#0F3D5E]"
                        />
                        {draft.invoiceDate && (
                          <div className="text-[11px] text-slate-500 mt-1">
                            Ngày HĐ: <span className="font-mono">{draft.invoiceDate}</span>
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
                          className="w-full h-8 rounded border border-slate-300 bg-white px-2 text-right font-mono tabular-nums text-xs focus:outline-none focus:border-[#0F3D5E]"
                        />
                        <div className="text-[11px] text-slate-500 text-right mt-1 font-mono tabular-nums">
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
                          className={`w-full h-8 rounded border px-2 text-right font-mono tabular-nums text-xs font-medium focus:outline-none focus:border-[#0F3D5E] ${
                            draft.totalAmount <= 0
                              ? 'border-red-400 bg-red-50/40'
                              : 'border-slate-300 bg-white'
                          }`}
                        />
                        <div className="text-[11px] text-slate-500 text-right mt-1 font-mono tabular-nums">
                          {formatCurrency(draft.totalAmount)}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 align-top">
                        <input
                          type="datetime-local"
                          value={toDateTimeLocalValue(draft.addedAt)}
                          onChange={(e) =>
                            updateField(
                              draft.tempId,
                              'addedAt',
                              fromDateTimeLocalValue(e.target.value)
                            )
                          }
                          className="w-full h-8 rounded border border-slate-300 bg-white px-1.5 font-mono text-[11px] focus:outline-none focus:border-[#0F3D5E]"
                        />
                        <div className="text-[11px] text-slate-500 mt-1">
                          Kỳ: <strong>{formatAccountingMonth(toAccountingMonth(draft.addedAt))}</strong>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 align-top text-right">
                        <div className="inline-flex items-center gap-1">
                          {files[draft.fileIndex] && (
                            <button
                              type="button"
                              title="Xem trang PDF gốc"
                              onClick={() =>
                                setPreviewDraftId(isPreviewing ? null : draft.tempId)
                              }
                              className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                                isPreviewing
                                  ? 'bg-[#102A43] text-white border-[#102A43]'
                                  : 'bg-white text-[#475467] border-[#D3CCBE] hover:bg-[#FAF9F5]'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Bỏ dòng này"
                            onClick={() => handleRemoveDraft(draft.tempId)}
                            className="p-1.5 rounded border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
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
