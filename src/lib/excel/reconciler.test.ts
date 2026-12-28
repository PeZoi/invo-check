import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import type { Invoice } from '@/types/invoice';
import {
  buildParsedSheetData,
  checkSheetPeriodMismatch,
  detectHeaderAndMapping,
  findMissingInvoicesInOtherSheets,
  groupSheetsByYear,
  parseMonthFromSheetName,
  suggestSheetForMonth,
} from './reader';
import { reconcileInvoicesWithExcel } from './reconciler';

function makeInvoice(
  invoiceNumber: string,
  buyerName: string,
  totalAmount: number,
  preTaxAmount?: number
): Invoice {
  return {
    id: `id-${invoiceNumber}`,
    invoiceNumber,
    buyerName,
    totalAmount,
    preTaxAmount,
    addedAt: '2026-10-15T10:00:00.000Z',
    accountingMonth: '2026-10',
    sourceFileName: `${invoiceNumber}.pdf`,
    createdAt: '2026-10-15T10:00:00.000Z',
    updatedAt: '2026-10-15T10:00:00.000Z',
  };
}

describe('Excel reader & reconciliation engine', () => {
  it('gợi ý đúng tên sheet khớp tháng trong danh sách nhiều sheet', () => {
    const sheets = ['032025', '042025', '082026', '092026', '102026'];
    expect(suggestSheetForMonth(sheets, '2026-10')).toBe('102026');
    expect(suggestSheetForMonth(sheets, '2026-09')).toBe('092026');
  });

  it('nhận diện tháng từ tên sheet và cảnh báo đúng khi kỳ đang chọn lệch sheet', () => {
    expect(parseMonthFromSheetName('102026')).toBe('2026-10');
    expect(parseMonthFromSheetName('T09-2026')).toBe('2026-09');
    expect(parseMonthFromSheetName('Tháng 12 2026')).toBe('2026-12');
    expect(parseMonthFromSheetName('2026-11')).toBe('2026-11');
    expect(parseMonthFromSheetName('TongHop')).toBeNull();

    const sheets = ['092026', '102026', '112026', '122026'];

    const mismatch = checkSheetPeriodMismatch('2026-12', '102026', sheets);
    expect(mismatch.isMismatch).toBe(true);
    expect(mismatch.sheetMonth).toBe('2026-10');
    expect(mismatch.suggestedSheet).toBe('122026');

    const ok = checkSheetPeriodMismatch('2026-10', '102026', sheets);
    expect(ok.isMismatch).toBe(false);
    expect(ok.sheetMonth).toBe('2026-10');
    expect(ok.suggestedSheet).toBe('102026');
  });

  it('nhóm danh sách sheet theo năm mới nhất trước, đưa gợi ý lên đầu và sheet khác vào nhóm Khác', () => {
    const sheets = ['TongHop', '032025', '122025', '092026', '102026', '112026', 'DS_KH'];
    const grouped = groupSheetsByYear(sheets, '102026');

    expect(grouped.suggested).toBe('102026');
    expect(grouped.yearGroups.map((g) => g.year)).toEqual([2026, 2025]);
    expect(grouped.yearGroups[0].sheets.map((s) => s.name)).toEqual(['112026', '102026', '092026']);
    expect(grouped.yearGroups[1].sheets.map((s) => s.name)).toEqual(['122025', '032025']);
    expect(grouped.otherSheets).toEqual(['TongHop', 'DS_KH']);
  });

  it('tự động phát hiện dòng tiêu đề ở dòng 8 (index 7) đúng cấu trúc file kế toán thực tế', () => {
    const displayMatrix: string[][] = [
      ['', '', 'CÔNG TY CỔ PHẦN VAN SHINYI'],
      ['Tel:', '0251.6279 111', 'Giao dịch Ngân hàng'],
      ['Fax:', '0251.6279 117', 'Tên TK'],
      ['Mst:', '3600745497', 'Số TK', '', '', '', '', '', 'VƯƠNG', 'TRUNG'],
      ['', '', '', '', '', '', '', '', '7,090,388,974', '4,984,662,247'],
      ['', '', 'DOANH SỐ THÁNG 10/2026'],
      [''],
      // Dòng 8 (index 7): Header thực tế
      [
        'STT',
        'Ngày/tháng/năm',
        'Số hóa đơn',
        'Giá trị trước VAT',
        'Giá trị sau VAT',
        'Khách hàng',
        'Khách hàng của KD',
        'Người phụ trách',
      ],
      ['1', '10/1/2026', '00008603', '12,972,300', '14,010,084', 'BRIGHTEN', 'VƯƠNG', 'LINH'],
    ];

    const mapping = detectHeaderAndMapping(displayMatrix, 'Khách hàng của KD');
    expect(mapping.headerRowIndex).toBe(7);
    expect(mapping.dateCol).toBe(1);
    expect(mapping.invoiceNumberCol).toBe(2);
    expect(mapping.beforeVatCol).toBe(3);
    expect(mapping.afterVatCol).toBe(4);
    expect(mapping.customerCol).toBe(5);
    expect(mapping.ownerCol).toBe(6);
    expect(mapping.secondaryOwnerCol).toBe(7);
  });

  it('phát hiện chính xác đầy đủ các trạng thái: khớp, nhầm người, lệch tiền, thiếu, dư và trùng lặp', () => {
    const displayMatrix: string[][] = [
      ['DOANH SỐ THÁNG 10/2026'],
      [
        'STT',
        'Ngày/tháng/năm',
        'Số hóa đơn',
        'Giá trị trước VAT',
        'Giá trị sau VAT',
        'Khách hàng',
        'Khách hàng của KD',
        'Người phụ trách',
      ],
      // Dòng 3: Khớp hoàn toàn (kể cả khi Excel lưu '8603' không có số 0 đầu)
      ['1', '10/1/2026', '8603', '12,972,300', '14,010,084', 'BRIGHTEN', 'VƯƠNG', 'LINH'],
      // Dòng 4: Đúng VƯƠNG nhưng lệch số tiền sau VAT (ghi sai 38,000,000 thay vì 38,664,756)
      ['2', '10/2/2026', '00008604', '35,800,700', '38,000,000', 'TIÊN DƯƠNG', 'VƯƠNG', 'LINH'],
      // Dòng 5: Hoá đơn của VƯƠNG bị kế toán ghi nhầm cho TRUNG!
      ['3', '10/3/2026', '00008605', '107,562,000', '116,166,960', 'XD AN GIANG', 'TRUNG', 'LINH'],
      // Dòng 6: Dư trên Excel (ghi cho VƯƠNG nhưng VƯƠNG chưa upload PDF)
      ['4', '10/4/2026', '00008615', '15,000,000', '16,200,000', 'KHÁCH MỚI', 'VƯƠNG', 'HƯƠNG'],
      // Dòng 7 & 8: Số HĐ bị lặp 2 dòng trên Excel
      ['5', '10/5/2026', '00008620', '10,000,000', '10,800,000', 'CÔNG TY Z', 'VƯƠNG', 'LINH'],
      ['6', '10/5/2026', '00008620', '10,000,000', '10,800,000', 'CÔNG TY Z', 'VƯƠNG', 'LINH'],
    ];

    const rawMatrix: unknown[][] = displayMatrix.map((row) =>
      row.map((cell) => {
        const cleaned = cell.replace(/,/g, '');
        return /^\d+$/.test(cleaned) && !cell.startsWith('0') ? Number(cleaned) : cell;
      })
    );

    const sheetData = buildParsedSheetData(
      '102026',
      displayMatrix,
      rawMatrix,
      undefined,
      'Khách hàng của KD'
    );

    const myInvoices: Invoice[] = [
      makeInvoice('00008603', 'BRIGHTEN', 14010084, 12972300),
      makeInvoice('00008604', 'TIÊN DƯƠNG', 38664756, 35800700),
      makeInvoice('00008605', 'XD AN GIANG', 116166960, 107562000),
      makeInvoice('00009999', 'THIẾU TRÊN EXCEL', 25000000, 23148148),
      makeInvoice('00008620', 'CÔNG TY Z', 10800000, 10000000),
    ];

    const result = reconcileInvoicesWithExcel({
      accountingMonth: '2026-10',
      myInvoices,
      sheetData,
      selectedOwners: ['VƯƠNG'],
      compareMode: 'after_vat',
      checkAmountMismatch: true,
      amountTolerance: 1,
    });

    expect(result.counts.matched).toBe(1);
    expect(result.counts.amountMismatch).toBe(1);
    expect(result.counts.wrongOwner).toBe(1);
    expect(result.counts.missingInExcel).toBe(1);
    expect(result.counts.extraInExcel).toBe(1);
    expect(result.counts.duplicateInExcel).toBe(1);

    const wrongOwnerItem = result.items.find((i) => i.invoiceNumberDisplay === '00008605');
    expect(wrongOwnerItem?.status).toBe('wrong_owner');
    expect(wrongOwnerItem?.reason).toContain('TRUNG');
    expect(wrongOwnerItem?.excelRow?.excelRowNumber).toBe(5);

    const mismatchItem = result.items.find((i) => i.invoiceNumberDisplay === '00008604');
    expect(mismatchItem?.status).toBe('amount_mismatch');
    expect(mismatchItem?.amountDiff).toBe(38000000 - 38664756);

    const missingItem = result.items.find((i) => i.invoiceNumberDisplay === '00009999');
    expect(missingItem?.status).toBe('missing_in_excel');

    const extraItem = result.items.find((i) => i.invoiceNumberDisplay === '00008615');
    expect(extraItem?.status).toBe('extra_in_excel');
  });

  it('tìm thấy hoá đơn bị thiếu ở sheet tháng khác để biết kế toán ghi trễ', () => {
    const wb = XLSX.utils.book_new();
    const sheet10 = XLSX.utils.aoa_to_sheet([
      ['STT', 'Số hóa đơn', 'Giá trị sau VAT', 'Khách hàng', 'Khách hàng của KD'],
      ['1', '00008603', 14010084, 'BRIGHTEN', 'VƯƠNG'],
    ]);
    const sheet11 = XLSX.utils.aoa_to_sheet([
      ['STT', 'Số hóa đơn', 'Giá trị sau VAT', 'Khách hàng', 'Khách hàng của KD'],
      ['1', '00009999', 25000000, 'CÔNG TY GHI TRỄ', 'VƯƠNG'],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet10, '102026');
    XLSX.utils.book_append_sheet(wb, sheet11, '112026');

    const res = findMissingInvoicesInOtherSheets(
      wb,
      ['102026', '112026'],
      '102026',
      ['9999', '7777'],
      'Khách hàng của KD'
    );

    expect(res.searchedSheetsCount).toBe(1);
    expect(res.matchesByInvoiceNo['9999']).toHaveLength(1);
    expect(res.matchesByInvoiceNo['9999'][0].sheetName).toBe('112026');
    expect(res.matchesByInvoiceNo['9999'][0].sheetMonth).toBe('2026-11');
    expect(res.matchesByInvoiceNo['9999'][0].owner).toBe('VƯƠNG');
    expect(res.matchesByInvoiceNo['7777']).toBeUndefined();
  });
});
