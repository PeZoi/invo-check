export interface Invoice {
  id: string;
  /** Số hoá đơn gốc, giữ nguyên số 0 đầu (ví dụ: "00009395") */
  invoiceNumber: string;
  /** Ký hiệu hoá đơn (ví dụ: "1C26TSY") */
  invoiceSymbol?: string;
  /** Tên đơn vị mua hàng hoặc họ tên người mua */
  buyerName: string;
  /** Mã số thuế đơn vị mua (nếu trích xuất được) */
  buyerTaxCode?: string;
  /** Tổng tiền thanh toán (sau VAT) */
  totalAmount: number;
  /** Cộng tiền hàng (trước VAT) */
  preTaxAmount?: number;
  /** Tiền thuế GTGT */
  vatAmount?: number;
  /** Ngày phát hành ghi trên hoá đơn PDF (YYYY-MM-DD), dùng tham khảo */
  invoiceDate?: string;
  /**
   * Ngày giờ thêm hoá đơn (ISO 8601) — cột mốc chính để phân nhóm vào tháng.
   * Mặc định là thời điểm upload và có thể chỉnh sửa linh hoạt.
   */
  addedAt: string;
  /** Kỳ hạch toán dẫn xuất từ addedAt, định dạng "YYYY-MM" (ví dụ: "2026-10") */
  accountingMonth: string;
  /** Tên file PDF nguồn hoặc "Nhập thủ công" */
  sourceFileName: string;
  /** Danh sách số trang (1-based) trong file PDF nguồn tạo nên hoá đơn này */
  sourcePages?: number[];
  /** Ghi chú nội bộ */
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type DraftConfidence = 'high' | 'medium' | 'low';

export interface DraftInvoice {
  tempId: string;
  invoiceNumber: string;
  invoiceSymbol: string;
  buyerName: string;
  buyerTaxCode: string;
  totalAmount: number;
  preTaxAmount?: number;
  vatAmount?: number;
  invoiceDate?: string;
  addedAt: string;
  sourceFileName: string;
  sourcePages: number[];
  /** Chỉ số file trong batch upload hiện tại để mở preview trang PDF gốc */
  fileIndex: number;
  confidence: DraftConfidence;
  warnings: string[];
  rawSnippet?: string;
  selected: boolean;
}

export type AmountCompareMode = 'after_vat' | 'before_vat';

export interface AppSettings {
  /** Danh sách tên chủ sở hữu mặc định trên file Excel (ví dụ: ["VƯƠNG"]) */
  defaultOwnerNames: string[];
  /** Tên cột chủ sở hữu ưa thích (ví dụ: "Khách hàng của KD") */
  preferredOwnerColumn: string;
  /** So sánh số tiền theo giá trị sau VAT hoặc trước VAT */
  amountCompareMode: AmountCompareMode;
  /** Sai số làm tròn tiền tệ cho phép (VNĐ) */
  amountTolerance: number;
  /** Có kiểm tra lệch số tiền khi đối chiếu hay không */
  checkAmountMismatch: boolean;
  /** Tên người dùng / bộ phận hiển thị trên báo cáo */
  profileName: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultOwnerNames: [],
  preferredOwnerColumn: 'Khách hàng của KD',
  amountCompareMode: 'after_vat',
  amountTolerance: 1,
  checkAmountMismatch: true,
  profileName: 'Kinh doanh',
};
