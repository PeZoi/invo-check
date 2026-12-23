import * as XLSX from 'xlsx';
import type { ReconciliationResult, ReconciliationStatus } from '@/types/reconciliation';
import { formatAccountingMonth, formatCurrency } from '@/lib/utils/format';

export const STATUS_LABELS: Record<ReconciliationStatus, string> = {
  matched: 'Đã khớp',
  wrong_owner: 'Nhầm sang người khác',
  amount_mismatch: 'Lệch số tiền',
  missing_in_excel: 'Thiếu trên Excel',
  extra_in_excel: 'Dư trên Excel (chưa tải PDF)',
  duplicate_in_excel: 'Trùng lặp trên Excel',
};

/**
 * Tạo báo cáo dạng văn bản sạch sẽ (không emoji) để copy dán gửi kế toán qua Zalo/Email.
 */
export function buildAccountantSummaryText(result: ReconciliationResult): string {
  const lines: string[] = [];
  const monthLabel = formatAccountingMonth(result.accountingMonth);
  const ownerLabel =
    result.selectedOwners.length > 0 ? result.selectedOwners.join(', ') : 'Chưa lọc tên';

  lines.push(`BÁO CÁO ĐỐI CHIẾU HOÁ ĐƠN — ${monthLabel.toUpperCase()}`);
  lines.push(`Sheet Excel: ${result.sheetName} | Chủ sở hữu: ${ownerLabel}`);
  lines.push(
    `Tổng hợp: Khớp ${result.counts.matched}/${result.counts.totalMyInvoices} hoá đơn | Nhầm người: ${result.counts.wrongOwner} | Thiếu trên Excel: ${result.counts.missingInExcel} | Lệch tiền: ${result.counts.amountMismatch} | Dư trên Excel: ${result.counts.extraInExcel}`
  );
  lines.push('');

  const addSection = (title: string, status: ReconciliationStatus) => {
    const matched = result.items.filter((i) => i.status === status);
    if (matched.length === 0) return;
    lines.push(`${title} (${matched.length}):`);
    matched.forEach((item, idx) => {
      const buyer = item.invoice?.buyerName || item.excelRow?.customer || '';
      lines.push(`  ${idx + 1}. HĐ ${item.invoiceNumberDisplay}${buyer ? ` (${buyer})` : ''}: ${item.reason}`);
    });
    lines.push('');
  };

  addSection('1. HOÁ ĐƠN BỊ GHI NHẦM SANG NGƯỜI KHÁC', 'wrong_owner');
  addSection('2. HOÁ ĐƠN THIẾU TRÊN FILE EXCEL KẾ TOÁN', 'missing_in_excel');
  addSection('3. HOÁ ĐƠN BỊ LỆCH SỐ TIỀN', 'amount_mismatch');
  addSection('4. HOÁ ĐƠN BỊ TRÙNG LẶP TRÊN EXCEL', 'duplicate_in_excel');
  addSection('5. HOÁ ĐƠN CÓ TRÊN EXCEL NHƯNG CHƯA CÓ TRONG SỔ CÁ NHÂN', 'extra_in_excel');

  if (
    result.counts.wrongOwner === 0 &&
    result.counts.missingInExcel === 0 &&
    result.counts.amountMismatch === 0 &&
    result.counts.duplicateInExcel === 0 &&
    result.counts.extraInExcel === 0
  ) {
    lines.push('Kết luận: Toàn bộ hoá đơn đã khớp 100%, không phát hiện sai lệch.');
  }

  return lines.join('\n').trim();
}

/**
 * Xuất kết quả đối chiếu ra file Excel (.xlsx) gồm sheet Tổng hợp và sheet Chi tiết.
 */
export function exportReconciliationToExcel(result: ReconciliationResult): void {
  const summaryRows = [
    { 'Chỉ tiêu': 'Kỳ đối chiếu', 'Giá trị': formatAccountingMonth(result.accountingMonth) },
    { 'Chỉ tiêu': 'Sheet Excel đã chọn', 'Giá trị': result.sheetName },
    {
      'Chỉ tiêu': 'Tên chủ sở hữu đối chiếu',
      'Giá trị': result.selectedOwners.join(', ') || 'Tất cả',
    },
    { 'Chỉ tiêu': 'Tổng số hoá đơn của tôi', 'Giá trị': result.counts.totalMyInvoices },
    { 'Chỉ tiêu': 'Đã khớp hoàn toàn', 'Giá trị': result.counts.matched },
    { 'Chỉ tiêu': 'Nhầm sang người khác', 'Giá trị': result.counts.wrongOwner },
    { 'Chỉ tiêu': 'Thiếu trên Excel', 'Giá trị': result.counts.missingInExcel },
    { 'Chỉ tiêu': 'Lệch số tiền', 'Giá trị': result.counts.amountMismatch },
    { 'Chỉ tiêu': 'Trùng lặp trên Excel', 'Giá trị': result.counts.duplicateInExcel },
    { 'Chỉ tiêu': 'Dư trên Excel (chưa upload PDF)', 'Giá trị': result.counts.extraInExcel },
    { 'Chỉ tiêu': 'Tổng tiền hoá đơn của tôi', 'Giá trị': formatCurrency(result.myTotalAmount) },
    {
      'Chỉ tiêu': 'Tổng tiền ghi cho tôi trên Excel',
      'Giá trị': formatCurrency(result.excelOwnerTotalAmount),
    },
  ];

  const detailRows = result.items.map((item, idx) => ({
    STT: idx + 1,
    'Trạng thái': STATUS_LABELS[item.status],
    'Số hoá đơn': item.invoiceNumberDisplay,
    'Dòng Excel': item.excelRow?.excelRowNumber ?? '',
    'Khách hàng (PDF)': item.invoice?.buyerName || '',
    'Khách hàng (Excel)': item.excelRow?.customer || '',
    'KD trên Excel': item.excelRow?.owner || '',
    'Tiền trên PDF': item.expectedAmount ?? '',
    'Tiền trên Excel': item.actualExcelAmount ?? '',
    'Chênh lệch': item.amountDiff ?? '',
    'Chi tiết kiểm tra': item.reason,
  }));

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 32 }, { wch: 34 }];

  const wsDetail = XLSX.utils.json_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 14 },
    { wch: 11 },
    { wch: 34 },
    { wch: 24 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 52 },
  ];

  XLSX.utils.book_append_sheet(wb, wsSummary, 'TongHop');
  XLSX.utils.book_append_sheet(wb, wsDetail, 'ChiTietDoiChieu');

  XLSX.writeFile(wb, `doi-chieu-${result.accountingMonth}-${result.sheetName}.xlsx`);
}
