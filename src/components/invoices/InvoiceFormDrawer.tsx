'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FileUp,
  Loader2,
  ZoomIn,
  X,
} from 'lucide-react';
import type { Invoice } from '@/types/invoice';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
  loadInvoicePreviewImages,
  saveInvoicePreviewImages,
} from '@/lib/storage/pdf-preview-cache';
import { renderPdfPageToCanvas } from '@/lib/pdf/extractor';
import {
  deriveAccountingMonth,
  formatAccountingMonth,
  formatCurrency,
  fromDateTimeLocalValue,
  isValidAccountingMonth,
  parseVietnameseAmount,
  toAccountingMonth,
  toAccountingMonthFromInvoiceDate,
  toDateTimeLocalValue,
  truncateMiddleFileName,
} from '@/lib/utils/format';

interface InvoiceFormDrawerProps {
  open: boolean;
  onClose: () => void;
  editingInvoice: Invoice | null;
  defaultMonth?: string;
  onSave: (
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
  ) => void;
}

export function InvoiceFormDrawer({
  open,
  onClose,
  editingInvoice,
  defaultMonth,
  onSave,
}: InvoiceFormDrawerProps) {
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceSymbol, setInvoiceSymbol] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerTaxCode, setBuyerTaxCode] = useState('');
  const [preTaxInput, setPreTaxInput] = useState('');
  const [vatInput, setVatInput] = useState('');
  const [totalInput, setTotalInput] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [accountingMonth, setAccountingMonth] = useState('');
  const [monthManuallyEdited, setMonthManuallyEdited] = useState(false);
  const [addedAtLocal, setAddedAtLocal] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Trạng thái ảnh trang PDF bên trái ngăn 560px
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [previewPageIdx, setPreviewPageIdx] = useState(0);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const attachPdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPreviewPageIdx(0);
    setZoomedImage(null);

    if (editingInvoice) {
      setInvoiceNumber(editingInvoice.invoiceNumber);
      setInvoiceSymbol(editingInvoice.invoiceSymbol || '');
      setBuyerName(editingInvoice.buyerName);
      setBuyerTaxCode(editingInvoice.buyerTaxCode || '');
      setPreTaxInput(
        editingInvoice.preTaxAmount !== undefined ? String(editingInvoice.preTaxAmount) : ''
      );
      setVatInput(editingInvoice.vatAmount !== undefined ? String(editingInvoice.vatAmount) : '');
      setTotalInput(String(editingInvoice.totalAmount));
      setInvoiceDate(editingInvoice.invoiceDate || '');
      setAccountingMonth(
        isValidAccountingMonth(editingInvoice.accountingMonth)
          ? editingInvoice.accountingMonth
          : deriveAccountingMonth(editingInvoice.invoiceDate, editingInvoice.addedAt)
      );
      const derivedFromDate = toAccountingMonthFromInvoiceDate(editingInvoice.invoiceDate);
      setMonthManuallyEdited(
        derivedFromDate !== null && derivedFromDate !== editingInvoice.accountingMonth
      );
      setAddedAtLocal(toDateTimeLocalValue(editingInvoice.addedAt));
      setNote(editingInvoice.note || '');

      // Tải ảnh trang PDF đã lưu trong IndexedDB (nếu có)
      let cancelled = false;
      setLoadingPreview(true);
      loadInvoicePreviewImages(editingInvoice.id).then((imgs) => {
        if (!cancelled) {
          setPreviewImages(imgs);
          setLoadingPreview(false);
        }
      });
      return () => {
        cancelled = true;
      };
    } else {
      const now = new Date();
      const defaultIso = now.toISOString();
      const initialMonth =
        defaultMonth && defaultMonth !== 'ALL' && isValidAccountingMonth(defaultMonth)
          ? defaultMonth
          : toAccountingMonth(defaultIso);
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      setInvoiceNumber('');
      setInvoiceSymbol('');
      setBuyerName('');
      setBuyerTaxCode('');
      setPreTaxInput('');
      setVatInput('');
      setTotalInput('');
      setInvoiceDate(initialMonth === toAccountingMonth(defaultIso) ? todayStr : `${initialMonth}-01`);
      setAccountingMonth(initialMonth);
      setMonthManuallyEdited(false);
      setAddedAtLocal(toDateTimeLocalValue(defaultIso));
      setNote('');
      setPreviewImages([]);
      setLoadingPreview(false);
    }
  }, [open, editingInvoice, defaultMonth]);

  const parsedTotal = parseVietnameseAmount(totalInput) ?? 0;
  const parsedPreTax = parseVietnameseAmount(preTaxInput) ?? undefined;
  const parsedVat = parseVietnameseAmount(vatInput) ?? undefined;
  const monthFromInvoiceDate = toAccountingMonthFromInvoiceDate(invoiceDate);
  const effectiveMonth = isValidAccountingMonth(accountingMonth)
    ? accountingMonth
    : deriveAccountingMonth(invoiceDate, fromDateTimeLocalValue(addedAtLocal));

  const handleInvoiceDateChange = (nextDate: string) => {
    setInvoiceDate(nextDate);
    const nextDerived = toAccountingMonthFromInvoiceDate(nextDate);
    if (nextDerived && !monthManuallyEdited) {
      setAccountingMonth(nextDerived);
    }
  };

  // Cho phép đính kèm file PDF cục bộ để hiển thị ngay cạnh ô sửa cho các hoá đơn cũ
  const handleAttachPdfPreview = async (file: File | undefined) => {
    if (!file || !editingInvoice) return;
    setLoadingPreview(true);
    try {
      const pagesToRender =
        editingInvoice.sourcePages && editingInvoice.sourcePages.length > 0
          ? editingInvoice.sourcePages.slice(0, 2)
          : [1];
      const images: string[] = [];
      for (const pageNo of pagesToRender) {
        const canvas = document.createElement('canvas');
        await renderPdfPageToCanvas(file, pageNo, canvas, 1.0);
        images.push(canvas.toDataURL('image/jpeg', 0.78));
      }
      setPreviewImages(images);
      setPreviewPageIdx(0);
      await saveInvoicePreviewImages(editingInvoice.id, images);
    } catch {
      // Bỏ qua nếu file không đọc được
    } finally {
      setLoadingPreview(false);
      if (attachPdfInputRef.current) attachPdfInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceNumber.trim()) {
      setError('Vui lòng nhập số hoá đơn.');
      return;
    }
    if (!buyerName.trim()) {
      setError('Vui lòng nhập tên người mua hoặc đơn vị.');
      return;
    }
    if (parsedTotal <= 0) {
      setError('Tổng tiền thanh toán phải lớn hơn 0.');
      return;
    }

    onSave(
      {
        invoiceNumber: invoiceNumber.trim(),
        invoiceSymbol: invoiceSymbol.trim() || undefined,
        buyerName: buyerName.trim(),
        buyerTaxCode: buyerTaxCode.trim() || undefined,
        totalAmount: parsedTotal,
        preTaxAmount: parsedPreTax,
        vatAmount: parsedVat,
        invoiceDate: invoiceDate || undefined,
        accountingMonth: effectiveMonth,
        addedAt: fromDateTimeLocalValue(addedAtLocal),
        sourceFileName: editingInvoice?.sourceFileName || 'Nhập thủ công',
        note: note.trim() || undefined,
      },
      editingInvoice?.id
    );
    onClose();
  };

  const activePreviewUrl = previewImages[previewPageIdx] || null;

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        widthClass="max-w-[560px]"
        title={
          editingInvoice
            ? `Hoá đơn #${editingInvoice.invoiceNumber}`
            : 'Thêm hoá đơn thủ công'
        }
        subtitle={
          editingInvoice
            ? truncateMiddleFileName(editingInvoice.sourceFileName, 36)
            : 'Kỳ hoá đơn mặc định lấy theo ngày lập và có thể sửa tay.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Huỷ
            </Button>
            <Button variant="primary" onClick={handleSubmit}>
              {editingInvoice ? 'Lưu thay đổi' : 'Thêm hoá đơn'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-[8px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp">
              {error}
            </div>
          )}

          {/* Khi xem/sửa hoá đơn: bố cục 2 cột — Ảnh trang PDF bên trái, các trường sửa bên phải */}
          <div
            className={
              editingInvoice
                ? 'grid grid-cols-1 sm:grid-cols-[185px_minmax(0,1fr)] gap-4 items-start'
                : 'space-y-4'
            }
          >
            {editingInvoice && (
              <div className="sm:sticky sm:top-0 space-y-2">
                <div className="flex items-center justify-between text-[12px] font-semibold text-muted">
                  <span>Trang PDF gốc</span>
                  {previewImages.length > 1 && (
                    <span className="font-mono">
                      {previewPageIdx + 1}/{previewImages.length}
                    </span>
                  )}
                </div>

                <div className="rounded-[10px] border border-line bg-paper overflow-hidden min-h-[240px] flex flex-col items-center justify-center relative">
                  {loadingPreview ? (
                    <div className="flex flex-col items-center gap-2 p-4 text-[12px] text-muted">
                      <Loader2 className="w-5 h-5 animate-spin text-ledger" />
                      <span>Đang tải ảnh trang...</span>
                    </div>
                  ) : activePreviewUrl ? (
                    <div className="w-full relative group">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activePreviewUrl}
                        alt={`Ảnh trang hoá đơn #${editingInvoice.invoiceNumber}`}
                        className="w-full h-auto block cursor-zoom-in"
                        onClick={() => setZoomedImage(activePreviewUrl)}
                      />
                      <button
                        type="button"
                        onClick={() => setZoomedImage(activePreviewUrl)}
                        aria-label="Phóng to ảnh hoá đơn"
                        className="absolute bottom-2 right-2 p-1.5 rounded-[8px] bg-[#0B120F]/80 text-[#FFFDF8] opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 text-center space-y-2.5">
                      <FileText
                        className="w-7 h-7 text-muted mx-auto"
                        strokeWidth={1.5}
                      />
                      <p className="text-[12px] text-muted leading-snug">
                        Chưa có ảnh trang PDF lưu cục bộ cho hoá đơn này.
                      </p>
                      <input
                        ref={attachPdfInputRef}
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => handleAttachPdfPreview(e.target.files?.[0])}
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => attachPdfInputRef.current?.click()}
                      >
                        <FileUp className="w-3.5 h-3.5" strokeWidth={1.85} />
                        Mở PDF xem
                      </Button>
                    </div>
                  )}
                </div>

                {previewImages.length > 1 && (
                  <div className="flex items-center justify-between gap-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={previewPageIdx <= 0}
                      onClick={() => setPreviewPageIdx((i) => Math.max(0, i - 1))}
                      aria-label="Trang trước"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </Button>
                    <span className="text-[11px] font-mono text-muted">
                      Trang {editingInvoice.sourcePages?.[previewPageIdx] ?? previewPageIdx + 1}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={previewPageIdx >= previewImages.length - 1}
                      onClick={() =>
                        setPreviewPageIdx((i) => Math.min(previewImages.length - 1, i + 1))
                      }
                      aria-label="Trang sau"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Cột phải: Các trường chỉnh sửa */}
            <div className="space-y-3.5 min-w-0">
              <div className="p-3.5 rounded-[10px] border border-line border-l-4 border-l-ledger bg-paper space-y-2.5">
                <div className="grid grid-cols-1 gap-2.5">
                  <Input
                    label="Ngày lập trên hoá đơn"
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => handleInvoiceDateChange(e.target.value)}
                    className="font-mono"
                  />
                  <Input
                    label="Kỳ hoá đơn *"
                    type="month"
                    value={effectiveMonth}
                    onChange={(e) => {
                      if (isValidAccountingMonth(e.target.value)) {
                        setAccountingMonth(e.target.value);
                        setMonthManuallyEdited(true);
                      }
                    }}
                    className="font-mono"
                    required
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px] text-ink">
                  <span>
                    Kỳ: <strong>{formatAccountingMonth(effectiveMonth)}</strong>
                  </span>
                  {monthFromInvoiceDate && monthFromInvoiceDate !== effectiveMonth && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountingMonth(monthFromInvoiceDate);
                        setMonthManuallyEdited(false);
                      }}
                      className="text-[12px] font-medium text-ledger hover:underline cursor-pointer"
                    >
                      Theo ngày lập ({formatAccountingMonth(monthFromInvoiceDate)})
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Input
                  label="Số hoá đơn *"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="00009395"
                  className="font-mono tabular-nums"
                  required
                />
                <Input
                  label="Ký hiệu"
                  value={invoiceSymbol}
                  onChange={(e) => setInvoiceSymbol(e.target.value)}
                  placeholder="1C26TSY"
                  className="font-mono"
                />
              </div>

              <Input
                label="Tên người mua / Đơn vị *"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="CÔNG TY TNHH ..."
                required
              />

              <div className="grid grid-cols-1 gap-2.5">
                <Input
                  label="Mã số thuế"
                  value={buyerTaxCode}
                  onChange={(e) => setBuyerTaxCode(e.target.value)}
                  placeholder="6300379125"
                  className="font-mono"
                />
                <Input
                  label="Ngày thêm vào sổ"
                  type="datetime-local"
                  value={addedAtLocal}
                  onChange={(e) => setAddedAtLocal(e.target.value)}
                  className="font-mono"
                  required
                />
              </div>

              <div className="pt-3 border-t border-line space-y-2.5">
                <div className="text-[13px] font-semibold text-ink">Giá trị (VNĐ)</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    label="Trước VAT"
                    value={preTaxInput}
                    onChange={(e) => setPreTaxInput(e.target.value)}
                    placeholder="12.538.400"
                    className="font-mono tabular-nums text-right"
                    hint={parsedPreTax !== undefined ? formatCurrency(parsedPreTax) : undefined}
                  />
                  <Input
                    label="Thuế GTGT"
                    value={vatInput}
                    onChange={(e) => setVatInput(e.target.value)}
                    placeholder="1.003.072"
                    className="font-mono tabular-nums text-right"
                    hint={parsedVat !== undefined ? formatCurrency(parsedVat) : undefined}
                  />
                </div>

                <Input
                  label="Tổng thanh toán (Sau VAT) *"
                  value={totalInput}
                  onChange={(e) => setTotalInput(e.target.value)}
                  placeholder="13.541.472"
                  className="font-mono tabular-nums text-right font-semibold"
                  hint={parsedTotal > 0 ? formatCurrency(parsedTotal) : undefined}
                  required
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-ink mb-1.5">
                  Ghi chú nội bộ
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chú đơn hàng hoặc lưu ý đối chiếu..."
                  className="w-full rounded-[8px] border border-line-strong bg-surface px-3 py-2 text-[14px] text-ink placeholder:text-muted/65 focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
                />
              </div>
            </div>
          </div>
        </form>
      </Drawer>

      {/* Lớp phóng to ảnh trang PDF khi bấm vào ảnh bên trái */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[90] bg-[#0B120F]/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to trang PDF"
          onClick={() => setZoomedImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImage(null)}
            aria-label="Đóng phóng to"
            className="fixed top-4 right-4 p-2 rounded-[8px] bg-surface text-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomedImage}
            alt="Trang hoá đơn phóng to"
            className="max-w-full max-h-[92vh] rounded-[8px] shadow-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
