import type { AmountCompareMode, Invoice } from '@/types/invoice';
import type {
  ParsedExcelRow,
  ParsedSheetData,
  ReconciliationCounts,
  ReconciliationItem,
  ReconciliationResult,
  ReconciliationStatus,
} from '@/types/reconciliation';
import {
  formatCurrency,
  normalizeInvoiceNo,
  normalizeVietnamese,
} from '@/lib/utils/format';

export interface ReconcileOptions {
  accountingMonth: string;
  myInvoices: Invoice[];
  sheetData: ParsedSheetData;
  selectedOwners: string[];
  compareMode: AmountCompareMode;
  checkAmountMismatch: boolean;
  amountTolerance: number;
}

const STATUS_PRIORITY: Record<ReconciliationStatus, number> = {
  wrong_owner: 1,
  missing_in_excel: 2,
  duplicate_in_excel: 3,
  amount_mismatch: 4,
  extra_in_excel: 5,
  matched: 6,
};

function getInvoiceCompareAmount(inv: Invoice, mode: AmountCompareMode): number {
  if (mode === 'before_vat' && inv.preTaxAmount !== undefined) {
    return inv.preTaxAmount;
  }
  return inv.totalAmount;
}

function getExcelCompareAmount(row: ParsedExcelRow, mode: AmountCompareMode): number | null {
  if (mode === 'before_vat') {
    return row.beforeVatAmount ?? row.afterVatAmount;
  }
  return row.afterVatAmount ?? row.beforeVatAmount;
}

/**
 * Engine đối chiếu 2 chiều giữa danh sách hoá đơn đã tải lên (PDF) và một Sheet Excel kế toán.
 * Phát hiện đầy đủ 6 trạng thái:
 * - matched: khớp số HĐ, đúng chủ sở hữu, khớp số tiền
 * - wrong_owner: có số HĐ trên Excel nhưng kế toán ghi cho nhân viên/KD khác
 * - amount_mismatch: đúng số HĐ & chủ sở hữu nhưng lệch số tiền
 * - missing_in_excel: có trong danh sách PDF nhưng không xuất hiện trong sheet Excel
 * - duplicate_in_excel: số hoá đơn xuất hiện trùng lặp nhiều dòng trên Excel
 * - extra_in_excel: trên Excel ghi tên mình nhưng mình chưa tải hoá đơn đó lên
 */
export function reconcileInvoicesWithExcel(options: ReconcileOptions): ReconciliationResult {
  const {
    accountingMonth,
    myInvoices,
    sheetData,
    selectedOwners,
    compareMode,
    checkAmountMismatch,
    amountTolerance,
  } = options;

  const ownerFilterEnabled =
    selectedOwners.length > 0 && sheetData.mapping.ownerCol !== null;
  const normalizedSelectedOwners = new Set(selectedOwners.map(normalizeVietnamese));

  const isOwnedByMe = (ownerText: string): boolean => {
    if (!ownerFilterEnabled) return true;
    const norm = normalizeVietnamese(ownerText);
    return norm.length > 0 && normalizedSelectedOwners.has(norm);
  };

  // Lập chỉ mục toàn bộ sheet Excel theo số hoá đơn chuẩn hoá
  const excelByNo = new Map<string, ParsedExcelRow[]>();
  for (const row of sheetData.rows) {
    if (!row.normalizedInvoiceNo) continue;
    const list = excelByNo.get(row.normalizedInvoiceNo) || [];
    list.push(row);
    excelByNo.set(row.normalizedInvoiceNo, list);
  }

  const myInvoiceNoSet = new Set<string>();
  const items: ReconciliationItem[] = [];
  const excelRowStatusMap: Record<number, ReconciliationStatus> = {};

  const counts: ReconciliationCounts = {
    totalMyInvoices: myInvoices.length,
    matched: 0,
    wrongOwner: 0,
    amountMismatch: 0,
    missingInExcel: 0,
    extraInExcel: 0,
    duplicateInExcel: 0,
  };

  let myTotalAmount = 0;

  // Chiều 1: Duyệt từng hoá đơn của mình kiểm tra trên toàn bộ sheet Excel
  for (const inv of myInvoices) {
    const expectedAmount = getInvoiceCompareAmount(inv, compareMode);
    myTotalAmount += expectedAmount;

    const normNo = normalizeInvoiceNo(inv.invoiceNumber);
    if (normNo) myInvoiceNoSet.add(normNo);

    const matchedRows = normNo ? excelByNo.get(normNo) || [] : [];

    // 1. Không thấy trên Excel -> Thiếu
    if (matchedRows.length === 0) {
      counts.missingInExcel++;
      items.push({
        key: `inv-${inv.id}`,
        status: 'missing_in_excel',
        invoiceNumberDisplay: inv.invoiceNumber,
        normalizedInvoiceNo: normNo,
        invoice: inv,
        expectedAmount,
        reason: 'Không tìm thấy số hoá đơn này trong sheet Excel kế toán.',
      });
      continue;
    }

    // 2. Xuất hiện nhiều hơn 1 dòng trùng số hoá đơn trên Excel
    if (matchedRows.length > 1) {
      counts.duplicateInExcel++;
      for (const r of matchedRows) {
        excelRowStatusMap[r.excelRowNumber] = 'duplicate_in_excel';
      }
      const lineDesc = matchedRows
        .map((r) => `dòng #${r.excelRowNumber} (${r.owner || 'không rõ KD'})`)
        .join(', ');
      items.push({
        key: `inv-${inv.id}`,
        status: 'duplicate_in_excel',
        invoiceNumberDisplay: inv.invoiceNumber,
        normalizedInvoiceNo: normNo,
        invoice: inv,
        excelRow: matchedRows[0],
        duplicateExcelRows: matchedRows,
        expectedAmount,
        actualExcelAmount: getExcelCompareAmount(matchedRows[0], compareMode) ?? undefined,
        reason: `Số hoá đơn bị lặp ${matchedRows.length} lần trên Excel: ${lineDesc}.`,
      });
      continue;
    }

    const row = matchedRows[0];
    const excelAmount = getExcelCompareAmount(row, compareMode);

    // 3. Có trên Excel nhưng ghi nhầm cho người khác!
    if (ownerFilterEnabled && !isOwnedByMe(row.owner)) {
      counts.wrongOwner++;
      excelRowStatusMap[row.excelRowNumber] = 'wrong_owner';
      items.push({
        key: `inv-${inv.id}`,
        status: 'wrong_owner',
        invoiceNumberDisplay: inv.invoiceNumber,
        normalizedInvoiceNo: normNo,
        invoice: inv,
        excelRow: row,
        expectedAmount,
        actualExcelAmount: excelAmount ?? undefined,
        reason: `Kế toán đang ghi cho "${row.owner || '(Trống)'}" tại dòng #${row.excelRowNumber} thay vì ${selectedOwners.join(', ')}.`,
      });
      continue;
    }

    // 4. Đúng số HĐ và đúng chủ sở hữu -> kiểm tra số tiền
    if (checkAmountMismatch && excelAmount !== null) {
      const diff = excelAmount - expectedAmount;
      if (Math.abs(diff) > amountTolerance) {
        counts.amountMismatch++;
        excelRowStatusMap[row.excelRowNumber] = 'amount_mismatch';
        const diffLabel = diff > 0 ? `+${formatCurrency(diff)}` : formatCurrency(diff);
        items.push({
          key: `inv-${inv.id}`,
          status: 'amount_mismatch',
          invoiceNumberDisplay: inv.invoiceNumber,
          normalizedInvoiceNo: normNo,
          invoice: inv,
          excelRow: row,
          expectedAmount,
          actualExcelAmount: excelAmount,
          amountDiff: diff,
          reason: `Lệch số tiền tại dòng #${row.excelRowNumber}: Excel ghi ${formatCurrency(excelAmount)}, hoá đơn PDF là ${formatCurrency(expectedAmount)} (${diffLabel}).`,
        });
        continue;
      }
    }

    // 5. Khớp hoàn toàn
    counts.matched++;
    excelRowStatusMap[row.excelRowNumber] = 'matched';
    items.push({
      key: `inv-${inv.id}`,
      status: 'matched',
      invoiceNumberDisplay: inv.invoiceNumber,
      normalizedInvoiceNo: normNo,
      invoice: inv,
      excelRow: row,
      expectedAmount,
      actualExcelAmount: excelAmount ?? undefined,
      amountDiff: excelAmount !== null ? excelAmount - expectedAmount : 0,
      reason: `Khớp hoàn toàn tại dòng #${row.excelRowNumber}.`,
    });
  }

  // Chiều 2: Kiểm tra các dòng trên Excel ghi tên mình nhưng chưa có trong danh sách PDF đã upload
  let excelOwnerTotalAmount = 0;

  for (const row of sheetData.rows) {
    if (!ownerFilterEnabled) {
      // Nếu không lọc theo tên chủ sở hữu, tổng Excel chỉ tính theo các dòng đã khớp
      if (myInvoiceNoSet.has(row.normalizedInvoiceNo)) {
        excelOwnerTotalAmount += getExcelCompareAmount(row, compareMode) ?? 0;
      }
      continue;
    }

    if (!isOwnedByMe(row.owner)) continue;

    const rowAmount = getExcelCompareAmount(row, compareMode) ?? 0;
    excelOwnerTotalAmount += rowAmount;

    if (!myInvoiceNoSet.has(row.normalizedInvoiceNo)) {
      counts.extraInExcel++;
      excelRowStatusMap[row.excelRowNumber] = 'extra_in_excel';
      items.push({
        key: `extra-${row.excelRowNumber}-${row.normalizedInvoiceNo}`,
        status: 'extra_in_excel',
        invoiceNumberDisplay: row.invoiceNumberRaw,
        normalizedInvoiceNo: row.normalizedInvoiceNo,
        excelRow: row,
        actualExcelAmount: rowAmount,
        reason: `Dòng #${row.excelRowNumber} trên Excel ghi cho "${row.owner}" nhưng chưa thấy trong danh sách hoá đơn bạn đã tải lên.`,
      });
    }
  }

  items.sort((a, b) => {
    const pDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;
    return a.invoiceNumberDisplay.localeCompare(b.invoiceNumberDisplay, undefined, {
      numeric: true,
    });
  });

  return {
    accountingMonth,
    sheetName: sheetData.sheetName,
    selectedOwners,
    compareMode,
    items,
    counts,
    myTotalAmount,
    excelOwnerTotalAmount,
    excelRowStatusMap,
  };
}
