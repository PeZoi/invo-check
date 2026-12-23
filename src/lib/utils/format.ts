/**
 * Chuẩn hoá chuỗi tiếng Việt về dạng không dấu, viết thường, gọn khoảng trắng.
 * Dùng cho so khớp từ khóa tiêu đề Excel, tìm kiếm và nhận diện nhãn PDF.
 */
export function normalizeVietnamese(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chuẩn hoá số hoá đơn để đối chiếu an toàn giữa PDF và Excel:
 * - Bỏ khoảng trắng và ký tự thừa ở 2 đầu.
 * - Nếu là dãy chữ số (ví dụ "00008603" hoặc "8603"), bỏ các số 0 ở đầu ("8603").
 * - Nếu chỉ toàn số 0 ("0000"), trả về "0".
 */
export function normalizeInvoiceNo(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw)
    .trim()
    .replace(/[\s\-_.,]/g, '');
  if (!cleaned) return '';
  if (/^\d+$/.test(cleaned)) {
    const stripped = cleaned.replace(/^0+/, '');
    return stripped.length > 0 ? stripped : '0';
  }
  return cleaned.toUpperCase();
}

/**
 * Phân tích chuỗi tiền tệ từ PDF hoặc Excel sang number (VNĐ).
 * Hỗ trợ:
 * - Định dạng VN: "13.541.472" hoặc "13.541.472,00"
 * - Định dạng Mỹ/Excel: "13,541,472" hoặc "13,541,472.00"
 * - Số nguyên: 13541472
 * - Ô trống / gạch ngang "-": null
 */
export function parseVietnameseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw) : null;
  }

  const text = String(raw)
    .replace(/₫|vnd|vnđ|đ/gi, '')
    .replace(/\s+/g, '')
    .trim();

  if (!text || text === '-' || text === '–' || text === '—') {
    return null;
  }

  // Xử lý dấu âm dạng ngoặc kế toán "(12,000)"
  const isNegative = text.startsWith('-') || (text.startsWith('(') && text.endsWith(')'));
  const unsigned = text.replace(/^[-(]+|\)+$/g, '');

  if (!/^[\d.,]+$/.test(unsigned)) {
    return null;
  }

  const dotCount = (unsigned.match(/\./g) || []).length;
  const commaCount = (unsigned.match(/,/g) || []).length;

  let numericStr = unsigned;

  if (dotCount > 0 && commaCount > 0) {
    // Dấu xuất hiện sau cùng là dấu thập phân
    const lastDot = unsigned.lastIndexOf('.');
    const lastComma = unsigned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Kiểu VN: 13.541.472,50
      numericStr = unsigned.replace(/\./g, '').replace(',', '.');
    } else {
      // Kiểu Mỹ: 13,541,472.50
      numericStr = unsigned.replace(/,/g, '');
    }
  } else if (dotCount > 1) {
    // Nhiều dấu chấm -> ngăn cách hàng nghìn kiểu VN (13.541.472)
    numericStr = unsigned.replace(/\./g, '');
  } else if (commaCount > 1) {
    // Nhiều dấu phẩy -> ngăn cách hàng nghìn kiểu Mỹ (13,541,472)
    numericStr = unsigned.replace(/,/g, '');
  } else if (dotCount === 1) {
    const [, after] = unsigned.split('.');
    // Nếu sau dấu chấm đúng 3 chữ số (vd: 500.000) -> hàng nghìn
    numericStr = after.length === 3 ? unsigned.replace('.', '') : unsigned;
  } else if (commaCount === 1) {
    const [, after] = unsigned.split(',');
    // Nếu sau dấu phẩy đúng 3 chữ số (vd: 500,000) -> hàng nghìn
    numericStr = after.length === 3 ? unsigned.replace(',', '') : unsigned.replace(',', '.');
  }

  const parsed = Number.parseFloat(numericStr);
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round(parsed);
  return isNegative ? -rounded : rounded;
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return '—';
  }
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + ' ₫';
}

export function formatNumber(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return '—';
  }
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount));
}

export function formatCompactCurrency(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

/**
 * Lấy kỳ tháng "YYYY-MM" theo múi giờ máy người dùng từ một chuỗi ISO datetime.
 */
export function toAccountingMonth(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getCurrentAccountingMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function formatAccountingMonth(ym: string): string {
  const [year, month] = ym.split('-');
  if (!year || !month) return ym;
  return `Tháng ${Number.parseInt(month, 10)}/${year}`;
}

export function formatShortMonth(ym: string): string {
  const [year, month] = ym.split('-');
  if (!year || !month) return ym;
  return `T${Number.parseInt(month, 10)}/${year.slice(-2)}`;
}

export function getPreviousMonth(ym: string): string {
  const [yearStr, monthStr] = ym.split('-');
  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10);
  if (!year || !month) return ym;
  const date = new Date(year, month - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Chuyển ISO datetime sang chuỗi hợp lệ cho <input type="datetime-local" /> theo giờ địa phương.
 */
export function toDateTimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

/**
 * Chuyển giá trị từ <input type="datetime-local" /> về ISO string chuẩn.
 */
export function fromDateTimeLocalValue(localValue: string): string {
  if (!localValue) return new Date().toISOString();
  const d = new Date(localValue);
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

export function formatDateTimeDisplay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

export function formatDateDisplay(isoDateOnly?: string): string {
  if (!isoDateOnly) return '—';
  const parts = isoDateOnly.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDateOnly;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
