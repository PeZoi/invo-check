'use client';

import React, { useEffect, useState } from 'react';
import type { Invoice } from '@/types/invoice';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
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
  lockIdentityFields?: boolean;
  isSaving?: boolean;
  serverError?: string | null;
  onSave: (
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
  ) => Promise<boolean> | boolean | void;
}

export function InvoiceFormDrawer({
  open,
  onClose,
  editingInvoice,
  defaultMonth,
  lockIdentityFields = false,
  isSaving = false,
  serverError = null,
  onSave,
}: InvoiceFormDrawerProps) {
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceSymbol, setInvoiceSymbol] = useState('');
  const [sellerTaxCode, setSellerTaxCode] = useState('');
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

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (editingInvoice) {
      setInvoiceNumber(editingInvoice.invoiceNumber);
      setInvoiceSymbol(editingInvoice.invoiceSymbol || '');
      setSellerTaxCode(editingInvoice.sellerTaxCode || '');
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
      setSellerTaxCode('');
      setBuyerName('');
      setBuyerTaxCode('');
      setPreTaxInput('');
      setVatInput('');
      setTotalInput('');
      setInvoiceDate(
        initialMonth === toAccountingMonth(defaultIso) ? todayStr : `${initialMonth}-01`
      );
      setAccountingMonth(initialMonth);
      setMonthManuallyEdited(false);
      setAddedAtLocal(toDateTimeLocalValue(defaultIso));
      setNote('');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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

    const ok = await onSave(
      {
        invoiceNumber: invoiceNumber.trim(),
        invoiceSymbol: invoiceSymbol.trim() || undefined,
        sellerTaxCode: sellerTaxCode.trim() || undefined,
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
        isManual: editingInvoice ? editingInvoice.isManual : true,
      },
      editingInvoice?.id
    );
    if (ok !== false) {
      onClose();
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      widthClass="max-w-[520px]"
      title={
        editingInvoice
          ? `Hoá đơn #${editingInvoice.invoiceNumber}`
          : 'Thêm hoá đơn thủ công'
      }
      subtitle={
        editingInvoice
          ? truncateMiddleFileName(editingInvoice.sourceFileName, 44)
          : 'Kỳ hoá đơn mặc định lấy theo ngày lập và có thể sửa tay.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Huỷ
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={isSaving}>
            {isSaving
              ? 'Đang lưu...'
              : editingInvoice
                ? 'Lưu thay đổi'
                : 'Thêm hoá đơn'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {(error || serverError) && (
          <div className="p-3 rounded-[8px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp">
            {error || serverError}
          </div>
        )}

        <div className="p-3.5 rounded-[10px] border border-line border-l-4 border-l-ledger bg-paper space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Số hoá đơn *"
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            placeholder="00009395"
            className="font-mono tabular-nums"
            disabled={Boolean(editingInvoice && lockIdentityFields)}
            required
          />
          <Input
            label="Ký hiệu"
            value={invoiceSymbol}
            onChange={(e) => setInvoiceSymbol(e.target.value)}
            placeholder="1C26TSY"
            className="font-mono"
            disabled={Boolean(editingInvoice && lockIdentityFields)}
          />
        </div>

        <Input
          label="MST người bán (tuỳ chọn)"
          value={sellerTaxCode}
          onChange={(e) => setSellerTaxCode(e.target.value)}
          placeholder="0312345678"
          className="font-mono"
          disabled={Boolean(editingInvoice && lockIdentityFields)}
          hint={
            editingInvoice && lockIdentityFields
              ? 'Gói Free cố định Số hoá đơn, Ký hiệu và MST người bán sau khi lưu.'
              : undefined
          }
        />

        <Input
          label="Tên người mua / Đơn vị *"
          value={buyerName}
          onChange={(e) => setBuyerName(e.target.value)}
          placeholder="CÔNG TY TNHH ..."
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

        <div className="pt-3 border-t border-line space-y-3">
          <div className="text-[13px] font-semibold text-ink">Giá trị (VNĐ)</div>
          <div className="grid grid-cols-2 gap-3">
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
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú đơn hàng hoặc lưu ý đối chiếu..."
            className="w-full rounded-[8px] border border-line-strong bg-surface px-3 py-2 text-[14px] text-ink placeholder:text-muted/65 focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
          />
        </div>
      </form>
    </Drawer>
  );
}
