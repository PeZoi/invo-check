import type { AmountCompareMode, Invoice } from './invoice';

export type ReconciliationStatus =
  | 'matched'
  | 'wrong_owner'
  | 'amount_mismatch'
  | 'missing_in_excel'
  | 'extra_in_excel'
  | 'duplicate_in_excel';

export interface ExcelColumnMapping {
  /** Chỉ số dòng tiêu đề (0-based trong sheet). Ví dụ dòng 8 trên Excel = index 7 */
  headerRowIndex: number;
  invoiceNumberCol: number | null;
  ownerCol: number | null;
  secondaryOwnerCol: number | null;
  afterVatCol: number | null;
  beforeVatCol: number | null;
  customerCol: number | null;
  dateCol: number | null;
}

export interface ParsedExcelRow {
  /** Số thứ tự dòng thực tế trong Excel (1-based) để báo kế toán chính xác */
  excelRowNumber: number;
  /** Mảng chuỗi hiển thị của toàn bộ các ô trong dòng */
  displayCells: string[];
  invoiceNumberRaw: string;
  normalizedInvoiceNo: string;
  owner: string;
  secondaryOwner: string;
  afterVatAmount: number | null;
  beforeVatAmount: number | null;
  customer: string;
  dateText: string;
}

export interface ParsedSheetData {
  sheetName: string;
  /** Ma trận chuỗi hiển thị toàn bộ sheet */
  displayMatrix: string[][];
  /** Ma trận giá trị thô (số/chuỗi/null) toàn bộ sheet */
  rawMatrix: unknown[][];
  /** Danh sách tên cột tại dòng header đang chọn */
  headers: string[];
  mapping: ExcelColumnMapping;
  rows: ParsedExcelRow[];
  /** Danh sách tên chủ sở hữu duy nhất trích từ ownerCol */
  uniqueOwners: string[];
}

export interface ReconciliationItem {
  key: string;
  status: ReconciliationStatus;
  invoiceNumberDisplay: string;
  normalizedInvoiceNo: string;
  invoice?: Invoice;
  excelRow?: ParsedExcelRow;
  /** Trong trường hợp 1 số HĐ lặp nhiều dòng trên Excel */
  duplicateExcelRows?: ParsedExcelRow[];
  /** Chênh lệch tiền (excelAmount - invoiceAmount) */
  amountDiff?: number;
  expectedAmount?: number;
  actualExcelAmount?: number;
  /** Thông điệp ngắn gọn giải thích nguyên nhân sai lệch */
  reason: string;
}

export interface ReconciliationCounts {
  totalMyInvoices: number;
  matched: number;
  wrongOwner: number;
  amountMismatch: number;
  missingInExcel: number;
  extraInExcel: number;
  duplicateInExcel: number;
}

export interface ReconciliationResult {
  accountingMonth: string;
  sheetName: string;
  selectedOwners: string[];
  compareMode: AmountCompareMode;
  items: ReconciliationItem[];
  counts: ReconciliationCounts;
  myTotalAmount: number;
  excelOwnerTotalAmount: number;
  /** Map số dòng Excel (1-based) -> trạng thái để tô màu trong bảng Sheet gốc */
  excelRowStatusMap: Record<number, ReconciliationStatus>;
}

export interface ReconciliationSummarySnapshot {
  id: string;
  accountingMonth: string;
  excelFileName: string;
  sheetName: string;
  selectedOwners: string[];
  checkedAt: string;
  counts: ReconciliationCounts;
  myTotalAmount: number;
  excelOwnerTotalAmount: number;
}
