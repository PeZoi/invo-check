import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  deriveAccountingMonth,
  toAccountingMonthFromInvoiceDate,
  truncateMiddleFileName,
} from './format';
import { computeRestorePreview, parseBackupExcel } from '@/lib/storage/backup';
import { parsePagesIntoDraftInvoices } from '@/lib/pdf/invoice-parser';
import type { Invoice } from '@/types/invoice';

describe('Kỳ hoá đơn theo ngày lập & tương thích file sao lưu cũ', () => {
  it('ưu tiên tính kỳ hoá đơn theo ngày lập trên hoá đơn, fallback sang ngày thêm nếu thiếu', () => {
    expect(toAccountingMonthFromInvoiceDate('2026-10-31')).toBe('2026-10');
    expect(toAccountingMonthFromInvoiceDate('31/10/2026')).toBe('2026-10');
    expect(toAccountingMonthFromInvoiceDate('')).toBeNull();

    // Tải lên tháng 12/2026 nhưng ngày lập hoá đơn là tháng 10/2026 -> phải vào kỳ 2026-10
    expect(deriveAccountingMonth('2026-10-28', '2026-12-05T08:30:00.000Z')).toBe('2026-10');
    // Không có ngày lập -> lấy theo ngày thêm
    expect(deriveAccountingMonth(undefined, '2026-12-05T08:30:00.000Z')).toBe('2026-12');
  });

  it('khôi phục file sao lưu Excel cũ giữ nguyên Kỳ tháng đã lưu và fallback đúng theo Ngày trên hoá đơn', async () => {
    const wb = XLSX.utils.book_new();
    const rows = [
      {
        STT: 1,
        'Kỳ tháng': '2026-09',
        'Ngày giờ thêm': '02/10/2026 09:00',
        'Số hoá đơn': '00001001',
        'Ngày trên hoá đơn': '2026-09-29',
        'Tên người mua / Đơn vị': 'CÔNG TY DEMO A',
        'Tổng tiền thanh toán': 10800000,
      },
      {
        STT: 2,
        // Dòng không có cột Kỳ tháng: phải ưu tiên lấy theo Ngày trên hoá đơn (2026-10), không lấy theo ngày thêm (2026-12)
        'Kỳ tháng': '',
        'Ngày giờ thêm': '05/12/2026 10:15',
        'Số hoá đơn': '00001002',
        'Ngày trên hoá đơn': '25/10/2026',
        'Tên người mua / Đơn vị': 'CÔNG TY DEMO B',
        'Tổng tiền thanh toán': 21600000,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'HoaDon');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const mockFile = {
      arrayBuffer: async () => bytes,
    } as unknown as File;

    const payload = await parseBackupExcel(mockFile);
    expect(payload.invoices).toHaveLength(2);
    expect(payload.invoices[0].accountingMonth).toBe('2026-09');
    expect(payload.invoices[0].invoiceDate).toBe('2026-09-29');

    expect(payload.invoices[1].accountingMonth).toBe('2026-10');
    expect(payload.invoices[1].invoiceDate).toBe('2026-10-25');
  });

  it('cắt tên file dài ở giữa và giữ phần đuôi .pdf', () => {
    expect(truncateMiddleFileName('ngan.pdf', 22)).toBe('ngan.pdf');
    const longName = 'HoaDon_GTGT_CongTy_TNHH_Demo_00009395.pdf';
    const truncated = truncateMiddleFileName(longName, 24);
    expect(truncated.length).toBeLessThanOrEqual(24);
    expect(truncated).toContain('…');
    expect(truncated.endsWith('.pdf')).toBe(true);
  });

  it('tính chính xác xem trước khôi phục (thêm, trùng, ghi đè) ở chế độ gộp và ghi đè', () => {
    const existing: Invoice[] = [
      {
        id: '1',
        invoiceNumber: '00001001',
        buyerName: 'CTY A',
        totalAmount: 1000000,
        addedAt: '2026-10-01T00:00:00.000Z',
        accountingMonth: '2026-10',
        sourceFileName: 'a.pdf',
        createdAt: '2026-10-01T00:00:00.000Z',
        updatedAt: '2026-10-01T00:00:00.000Z',
      },
    ];
    const payload = {
      version: 1 as const,
      exportedAt: '2026-10-10T00:00:00.000Z',
      invoices: [
        { ...existing[0], id: 'dup-id' }, // trùng số HĐ + kỳ
        {
          ...existing[0],
          id: '2',
          invoiceNumber: '00001002',
        },
      ],
      reconciliationHistory: [],
    };

    const mergePreview = computeRestorePreview(existing, payload, 'merge');
    expect(mergePreview.toAdd).toBe(1);
    expect(mergePreview.duplicates).toBe(1);
    expect(mergePreview.toOverwrite).toBe(0);

    const replacePreview = computeRestorePreview(existing, payload, 'replace');
    expect(replacePreview.toAdd).toBe(1);
    expect(replacePreview.duplicates).toBe(1);
    expect(replacePreview.toOverwrite).toBe(1);
  });

  it('tự đánh dấu trùng và bỏ chọn mặc định hoá đơn trùng số khi tải lên PDF', () => {
    const drafts = parsePagesIntoDraftInvoices(
      [
        {
          pageNumber: 1,
          fullText: '',
          lines: [
            'HÓA ĐƠN GIÁ TRỊ GIA TĂNG',
            'Ngày 18 tháng 10 năm 2026',
            'Ký hiệu: 1C26TSY',
            'Số: 00009395',
            'Tên đơn vị: CÔNG TY DEMO X',
            'Tổng cộng tiền thanh toán: 10.800.000',
          ],
        },
      ],
      {
        sourceFileName: 'demo.pdf',
        fileIndex: 0,
        defaultAddedAt: '2026-12-28T06:00:00.000Z',
        existingNormalizedNumbers: new Set(['9395']),
      }
    );

    expect(drafts).toHaveLength(1);
    expect(drafts[0].accountingMonth).toBe('2026-10');
    expect(drafts[0].isDuplicate).toBe(true);
    expect(drafts[0].duplicateScope).toBe('existing');
    expect(drafts[0].selected).toBe(false);
  });
});
