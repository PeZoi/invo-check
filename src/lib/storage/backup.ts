import * as XLSX from 'xlsx';
import type { AppSettings, Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { formatDateTimeDisplay, toAccountingMonth } from '@/lib/utils/format';

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  invoices: Invoice[];
  settings: AppSettings;
  reconciliationHistory: ReconciliationSummarySnapshot[];
}

export function downloadBackupJson(payload: Omit<BackupPayload, 'version' | 'exportedAt'>): void {
  const fullPayload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const blob = new Blob([JSON.stringify(fullPayload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `invocheck-backup-${stamp}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseBackupJson(rawText: string): BackupPayload {
  const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.invoices)) {
    throw new Error('File sao lưu không đúng định dạng InvoCheck.');
  }

  const sanitizedInvoices: Invoice[] = parsed.invoices
    .filter((item): item is Invoice => Boolean(item && typeof item.invoiceNumber === 'string'))
    .map((item) => {
      const addedAt = item.addedAt || new Date().toISOString();
      return {
        ...item,
        addedAt,
        accountingMonth: item.accountingMonth || toAccountingMonth(addedAt),
        totalAmount: Number(item.totalAmount) || 0,
        buyerName: item.buyerName || '',
        sourceFileName: item.sourceFileName || 'Khôi phục',
      };
    });

  return {
    version: 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    invoices: sanitizedInvoices,
    settings: parsed.settings as AppSettings,
    reconciliationHistory: Array.isArray(parsed.reconciliationHistory)
      ? parsed.reconciliationHistory
      : [],
  };
}

export function exportInvoicesToExcel(invoices: Invoice[], fileLabel: string): void {
  const rows = invoices.map((inv, idx) => ({
    STT: idx + 1,
    'Kỳ tháng': inv.accountingMonth,
    'Ngày giờ thêm': formatDateTimeDisplay(inv.addedAt),
    'Số hoá đơn': inv.invoiceNumber,
    'Ký hiệu': inv.invoiceSymbol || '',
    'Ngày trên hoá đơn': inv.invoiceDate || '',
    'Tên người mua / Đơn vị': inv.buyerName,
    'Mã số thuế': inv.buyerTaxCode || '',
    'Giá trị trước VAT': inv.preTaxAmount ?? '',
    'Tiền thuế GTGT': inv.vatAmount ?? '',
    'Tổng tiền thanh toán': inv.totalAmount,
    'File nguồn': inv.sourceFileName,
    'Trang PDF': inv.sourcePages?.join(', ') || '',
    'Ghi chú': inv.note || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 38 },
    { wch: 15 },
    { wch: 18 },
    { wch: 16 },
    { wch: 20 },
    { wch: 28 },
    { wch: 10 },
    { wch: 24 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'DanhSachHoaDon');
  XLSX.writeFile(workbook, `hoa-don-${fileLabel}.xlsx`);
}
