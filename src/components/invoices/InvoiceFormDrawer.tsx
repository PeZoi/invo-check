'use client';

import React, { useEffect, useState } from 'react';
import type { Invoice } from '@/types/invoice';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
  formatAccountingMonth,
  formatCurrency,
  fromDateTimeLocalValue,
  parseVietnameseAmount,
  toAccountingMonth,
  toDateTimeLocalValue,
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
  const [addedAtLocal, setAddedAtLocal] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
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
      setAddedAtLocal(toDateTimeLocalValue(editingInvoice.addedAt));
      setNote(editingInvoice.note || '');
    } else {
      const now = new Date();
      let defaultIso = now.toISOString();
      if (defaultMonth && defaultMonth !== 'ALL') {
        const currentYm = toAccountingMonth(defaultIso);
        if (currentYm !== defaultMonth) {
          const [y, m] = defaultMonth.split('-').map(Number);
          if (y && m) {
            defaultIso = new Date(y, m - 1, 15, now.getHours(), now.getMinutes()).toISOString();
          }
        }
      }
      setInvoiceNumber('');
      setInvoiceSymbol('');
      setBuyerName('');
      setBuyerTaxCode('');
      setPreTaxInput('');
      setVatInput('');
      setTotalInput('');
      setInvoiceDate('');
      setAddedAtLocal(toDateTimeLocalValue(defaultIso));
      setNote('');
    }
  }, [open, editingInvoice, defaultMonth]);

  const parsedTotal = parseVietnameseAmount(totalInput) ?? 0;
  const parsedPreTax = parseVietnameseAmount(preTaxInput) ?? undefined;
  const parsedVat = parseVietnameseAmount(vatInput) ?? undefined;
  const derivedMonth = toAccountingMonth(fromDateTimeLocalValue(addedAtLocal));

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
        addedAt: fromDateTimeLocalValue(addedAtLocal),
        sourceFileName: editingInvoice?.sourceFileName || 'Nhập thủ công',
        note: note.trim() || undefined,
      },
      editingInvoice?.id
    );
    onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={editingInvoice ? `Chỉnh sửa hoá đơn #${editingInvoice.invoiceNumber}` : 'Thêm hoá đơn thủ công'}
      subtitle="Ngày giờ thêm hoá đơn quyết định kỳ tháng hạch toán khi thống kê và đối chiếu."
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
          <div className="p-3 rounded-md border border-red-200 bg-red-50 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="p-4 rounded-xl border border-[#E5E0D5] border-l-4 border-l-[#102A43] bg-[#FAF9F5] space-y-2">
          <Input
            label="Ngày giờ thêm hoá đơn (Cột mốc tháng)"
            type="datetime-local"
            value={addedAtLocal}
            onChange={(e) => setAddedAtLocal(e.target.value)}
            required
          />
          <p className="text-xs text-[#102A43]">
            Hoá đơn này sẽ được xếp vào kỳ:{' '}
            <strong>{formatAccountingMonth(derivedMonth)}</strong>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Số hoá đơn *"
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            placeholder="Ví dụ: 00009395"
            className="font-mono tabular-nums"
            required
          />
          <Input
            label="Ký hiệu hoá đơn"
            value={invoiceSymbol}
            onChange={(e) => setInvoiceSymbol(e.target.value)}
            placeholder="Ví dụ: 1C26TSY"
            className="font-mono"
          />
        </div>

        <Input
          label="Tên người mua / Đơn vị mua hàng *"
          value={buyerName}
          onChange={(e) => setBuyerName(e.target.value)}
          placeholder="Ví dụ: CÔNG TY TNHH ĐẦU TƯ PHÁT TRIỂN H&M"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Mã số thuế người mua"
            value={buyerTaxCode}
            onChange={(e) => setBuyerTaxCode(e.target.value)}
            placeholder="Ví dụ: 6300379125"
            className="font-mono"
          />
          <Input
            label="Ngày phát hành trên hoá đơn"
            type="date"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
            className="font-mono"
          />
        </div>

        <div className="pt-3 border-t border-[#ECE8DF] space-y-3">
          <div className="text-xs font-semibold text-[#101828]">
            Giá trị thanh toán (VNĐ)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Tiền hàng (Trước VAT)"
              value={preTaxInput}
              onChange={(e) => setPreTaxInput(e.target.value)}
              placeholder="Ví dụ: 12.538.400"
              className="font-mono tabular-nums text-right"
              hint={parsedPreTax !== undefined ? formatCurrency(parsedPreTax) : undefined}
            />
            <Input
              label="Tiền thuế GTGT"
              value={vatInput}
              onChange={(e) => setVatInput(e.target.value)}
              placeholder="Ví dụ: 1.003.072"
              className="font-mono tabular-nums text-right"
              hint={parsedVat !== undefined ? formatCurrency(parsedVat) : undefined}
            />
          </div>

          <Input
            label="Tổng tiền thanh toán (Sau VAT) *"
            value={totalInput}
            onChange={(e) => setTotalInput(e.target.value)}
            placeholder="Ví dụ: 13.541.472"
            className="font-mono tabular-nums text-right font-semibold"
            hint={parsedTotal > 0 ? `Hiển thị: ${formatCurrency(parsedTotal)}` : undefined}
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#344054] mb-1.5">Ghi chú nội bộ</label>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú đơn hàng, điều kiện giao hàng hoặc lưu ý đối chiếu..."
            className="w-full rounded-lg border border-[#D3CCBE] bg-white px-3 py-2 text-sm text-[#101828] placeholder:text-[#98A2B3] transition-all focus:outline-none focus:border-[#102A43] focus:ring-2 focus:ring-[#102A43]/12"
          />
        </div>
      </form>
    </Drawer>
  );
}
