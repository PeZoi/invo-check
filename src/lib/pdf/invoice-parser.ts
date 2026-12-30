import type { DraftConfidence, DraftInvoice } from '@/types/invoice';
import type { ExtractedPdfPage } from './extractor';
import {
  deriveAccountingMonth,
  generateId,
  normalizeInvoiceNo,
  normalizeVietnamese,
  parseVietnameseAmount,
} from '@/lib/utils/format';

export interface PageFraction {
  current: number;
  total: number;
}

export interface AnalyzedPdfPage {
  pageNumber: number;
  lines: string[];
  invoiceNumber: string;
  invoiceSymbol: string;
  sellerTaxCode: string;
  invoiceDate?: string;
  buyerName: string;
  buyerTaxCode: string;
  totalAmount: number | null;
  preTaxAmount: number | null;
  vatAmount: number | null;
  isExplicitContinuation: boolean;
  pageFraction: PageFraction | null;
  hasTotals: boolean;
}

/**
 * Làm sạch giá trị trích xuất sau dấu hai chấm, loại bỏ đoạn tab sang cột kế bên nếu có.
 */
function cleanValueSegment(raw: string): string {
  return raw
    .replace(/^[\s\t:：\-]+/, '')
    .split('\t')[0]
    .replace(/\s+/g, ' ')
    .trim();
}

function flattenLine(line: string): string {
  return line.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Tìm giá trị tiền cuối cùng nằm trên một dòng khớp nhãn tiền tệ.
 */
function extractAmountFromLine(line: string, labelPattern: RegExp): number | null {
  const match = line.match(labelPattern);
  if (!match) return null;
  // Lấy phần sau nhãn
  const afterLabel = line.slice((match.index ?? 0) + match[0].length);
  // Tìm số tiền hợp lệ đầu tiên sau nhãn (cho phép có dấu chấm/phẩy hàng nghìn)
  const numMatch = afterLabel.match(/[:：\t ]*(-?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|-?\d+)/);
  if (!numMatch) return null;
  return parseVietnameseAmount(numMatch[1]);
}

function extractInvoiceNumber(lines: string[]): string {
  // Chỉ quét vùng đầu hoá đơn (trước phần thông tin đơn vị bán / bảng hàng)
  const sellerLineIdx = lines.findIndex((l) => {
    const n = normalizeVietnamese(l);
    return n.includes('don vi ban hang') || n.includes('ten don vi');
  });
  const scanLimit = sellerLineIdx > 0 ? Math.min(sellerLineIdx + 1, 18) : Math.min(lines.length, 15);
  const headerLines = lines.slice(0, scanLimit);

  // Loại bỏ các ngữ cảnh dễ nhầm với "Số hoá đơn"
  const isExcludedNumberLabel = (text: string): boolean => {
    const norm = normalizeVietnamese(text);
    return (
      norm.includes('ma so thue') ||
      norm.includes('so tai khoan') ||
      norm.includes('so luong') ||
      norm.includes('so tien') ||
      norm.includes('dien thoai')
    );
  };

  for (let i = 0; i < headerLines.length; i++) {
    const flat = flattenLine(headerLines[i]);
    if (isExcludedNumberLabel(flat)) continue;

    // 1. Khớp trực tiếp trên dòng đã gộp tab (KHÔNG dùng \b sau chữ "ố" vì JS \b chỉ nhận ASCII):
    // VD: "(增值發票) Số (發票編號): 00009395", "Số ( ): 00009395", "Số HĐ: 00009395"
    const directMatch = flat.match(
      /(?:^|\s)(?:Số|SỐ|So|SO)(?:\s*(?:HĐ|HD|hóa đơn|hoá đơn))?(?=\s|[:：(])(?!\s*(?:tài khoản|lượng|tiền|thuế|điện thoại|fax|đường|nhà))[^:\d]{0,30}[:：]\s*(\d{1,12})(?=\s|$)/i
    );
    if (directMatch) {
      return directMatch[1].trim();
    }

    // 2. Khớp trường hợp mất dấu ':' nhưng có nhãn Số + (chú thích) + dãy 5-10 chữ số ngay sau
    const looseMatch = flat.match(
      /(?:^|\s)(?:Số|SỐ|So|SO)(?:\s*(?:HĐ|HD|hóa đơn|hoá đơn))?(?=\s|\()\s*(?:\([^)]*\))?\s+(\d{5,10})(?=\s|$)/i
    );
    if (looseMatch) {
      return looseMatch[1].trim();
    }

    // 3. Khớp trường hợp nhãn "Số (發票編號):" nằm ở dòng này nhưng số "00009395" lệch tọa độ Y sang dòng liền kề (±1)
    const hasSoLabelOnly =
      /(?:^|\s)(?:Số|SỐ|So|SO)(?:\s*(?:HĐ|HD|hóa đơn|hoá đơn))?(?=\s|[:：(]|$)(?!\s*(?:tài khoản|lượng|tiền|thuế|điện thoại|fax|đường|nhà))[^:\d]{0,30}[:：]\s*$/i.test(
        flat
      ) ||
      /(?:^|\s)(?:Số|SỐ|So|SO)\s*$/i.test(flat);

    if (hasSoLabelOnly) {
      for (const offset of [1, -1]) {
        const neighbor = headerLines[i + offset];
        if (!neighbor) continue;
        const segments = neighbor.split('\t').map((s) => s.trim());
        // Tìm segment ở cuối dòng chứa dãy 5-10 chữ số (không phải năm 4 chữ số)
        for (let s = segments.length - 1; s >= 0; s--) {
          const seg = segments[s];
          const numOnly = seg.match(/^(?:\([^)]*\)\s*[:：]?\s*)?(\d{5,10})$/);
          if (numOnly) {
            return numOnly[1];
          }
        }
      }
    }
  }

  return '';
}

function extractInvoiceSymbol(lines: string[]): string {
  const sellerLineIdx = lines.findIndex((l) => {
    const n = normalizeVietnamese(l);
    return n.includes('don vi ban hang') || n.includes('ten don vi');
  });
  const scanLimit = sellerLineIdx > 0 ? Math.min(sellerLineIdx + 1, 18) : Math.min(lines.length, 15);
  const headerLines = lines.slice(0, scanLimit);

  for (let i = 0; i < headerLines.length; i++) {
    const flat = flattenLine(headerLines[i]);
    const match = flat.match(
      /(?:Ký hiệu|KÝ HIỆU|Ky hieu)[^:\n]{0,30}[:：]\s*([A-Z0-9/\-]{3,20})\b/i
    );
    if (match) {
      return match[1].trim();
    }

    // Trường hợp giá trị ký hiệu bị lệch dòng sang dòng liền kề
    if (/(?:Ký hiệu|KÝ HIỆU|Ky hieu)[^:\n]{0,30}[:：]\s*$/i.test(flat)) {
      const nextLine = headerLines[i + 1];
      if (nextLine) {
        const segments = nextLine.split('\t').map((s) => s.trim());
        const last = segments[segments.length - 1];
        if (last && /^[A-Z0-9/\-]{4,15}$/.test(last) && /[A-Z]/.test(last) && /\d/.test(last)) {
          return last;
        }
      }
    }
  }
  return '';
}

function extractInvoiceDate(lines: string[]): string | undefined {
  const headerLines = lines.slice(0, 20);
  for (const line of headerLines) {
    const match = line.match(
      /Ngày(?:\s*\([^)]*\))?\s*(\d{1,2})\s*tháng(?:\s*\([^)]*\))?\s*(\d{1,2})\s*năm(?:\s*\([^)]*\))?\s*(\d{4})/i
    );
    if (match) {
      const dd = match[1].padStart(2, '0');
      const mm = match[2].padStart(2, '0');
      const yyyy = match[3];
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return undefined;
}

function extractBuyerInfo(lines: string[]): {
  sellerTaxCode: string;
  buyerName: string;
  buyerTaxCode: string;
} {
  let sellerTaxCode = '';
  let companyName = '';
  let personalName = '';
  let buyerTaxCode = '';
  let enteredBuyerSection = false;
  let taxCodeCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const norm = normalizeVietnamese(line);

    // Dừng khi đã vào phần bảng hàng hoá
    if (norm.includes('ten hang hoa, dich vu') || norm.includes('ten hang hoa')) {
      break;
    }

    if (norm.includes('ho ten nguoi mua') || norm.includes('nguoi mua hang')) {
      enteredBuyerSection = true;
      const m = line.match(/(?:Họ tên người mua(?: hàng)?|Người mua hàng)(?:\s*\([^)]*\))?\s*[:：]\s*(.*)$/i);
      if (m) {
        const val = cleanValueSegment(m[1]);
        if (val && !normalizeVietnamese(val).startsWith('ten don vi')) {
          personalName = val;
        }
      }
    }

    // Bắt "Tên đơn vị" (không phải "Đơn vị bán hàng")
    if (
      (norm.includes('ten don vi') || norm.includes('don vi mua')) &&
      !norm.includes('don vi ban')
    ) {
      enteredBuyerSection = true;
      const m = line.match(/(?:Tên đơn vị|Đơn vị mua(?: hàng)?)(?:\s*\([^)]*\))?\s*[:：]\s*(.*)$/i);
      if (m) {
        let val = cleanValueSegment(m[1]);
        // Nếu tên công ty bị rớt sang dòng ngay dưới (trước Mã số thuế / Địa chỉ)
        if (!val && i + 1 < lines.length) {
          const nextNorm = normalizeVietnamese(lines[i + 1]);
          if (
            !nextNorm.includes('ma so thue') &&
            !nextNorm.includes('dia chi') &&
            !nextNorm.includes('hinh thuc')
          ) {
            val = cleanValueSegment(lines[i + 1]);
          }
        }
        if (val) {
          companyName = val;
        }
      }
    }

    // Mã số thuế: MST đầu tiên trước khu vực người mua là MST người bán, từ MST thứ 2 trở đi là MST người mua
    if (norm.includes('ma so thue')) {
      taxCodeCount++;
      const m = line.match(/Mã số thuế(?:\s*\([^)]*\))?\s*[:：]\s*([0-9\-\s]{8,20})/i);
      if (m) {
        const cleanedTax = m[1].replace(/\s+/g, '');
        if (!enteredBuyerSection && taxCodeCount === 1 && !sellerTaxCode) {
          sellerTaxCode = cleanedTax;
        } else {
          buyerTaxCode = cleanedTax;
        }
      }
    }
  }

  return {
    sellerTaxCode,
    buyerName: companyName || personalName,
    buyerTaxCode,
  };
}

function extractAmounts(lines: string[]): {
  totalAmount: number | null;
  preTaxAmount: number | null;
  vatAmount: number | null;
} {
  let totalAmount: number | null = null;
  let preTaxAmount: number | null = null;
  let vatAmount: number | null = null;

  for (const line of lines) {
    const norm = normalizeVietnamese(line);

    if (
      norm.includes('tong tien thanh toan') ||
      norm.includes('tong cong tien thanh toan')
    ) {
      const val = extractAmountFromLine(
        line,
        /Tổng\s*(?:cộng\s*)?tiền\s*thanh\s*toán(?:\s*\([^)]*\))?/i
      );
      if (val !== null) totalAmount = val;
    }

    if (norm.includes('cong tien hang')) {
      const val = extractAmountFromLine(
        line,
        /Cộng\s*tiền\s*hàng(?:\s*hóa,?\s*dịch\s*vụ)?(?:\s*\([^)]*\))?/i
      );
      if (val !== null) preTaxAmount = val;
    }

    if (norm.includes('tien thue gtgt')) {
      const val = extractAmountFromLine(
        line,
        /Tiền\s*thuế\s*GTGT(?:\s*\([^)]*\))?/i
      );
      if (val !== null) vatAmount = val;
    }
  }

  return { totalAmount, preTaxAmount, vatAmount };
}

function detectContinuationAndFraction(lines: string[]): {
  isExplicitContinuation: boolean;
  pageFraction: PageFraction | null;
} {
  let isExplicitContinuation = false;
  let pageFraction: PageFraction | null = null;

  // Quét 6 dòng đầu tìm dấu hiệu "Tiep theo trang truoc - trang 2/2"
  const topLines = lines.slice(0, 6);
  for (const line of topLines) {
    const norm = normalizeVietnamese(line);
    if (
      /tiep\s*theo\s*trang\s*truoc/.test(norm) ||
      /continued\s*from\s*previous\s*page/.test(norm)
    ) {
      isExplicitContinuation = true;
    }

    const trangMatch = norm.match(/trang\s*(\d{1,2})\s*\/\s*(\d{1,2})/);
    if (trangMatch) {
      const cur = Number.parseInt(trangMatch[1], 10);
      const total = Number.parseInt(trangMatch[2], 10);
      if (cur >= 1 && total >= 2 && cur <= total) {
        pageFraction = { current: cur, total };
        if (cur > 1) {
          isExplicitContinuation = true;
        }
      }
    }
  }

  // Quét 6 dòng cuối tìm dấu phân trang dạng "1/2", "2/2", "Trang 1/2"
  if (!pageFraction) {
    const bottomLines = lines.slice(-6);
    for (const line of bottomLines) {
      const segments = line.split('\t').map((s) => s.trim());
      for (const seg of segments) {
        const normSeg = normalizeVietnamese(seg);
        // Tránh khớp ngày tháng dd/mm/yyyy
        if (/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(normSeg)) continue;

        const m = normSeg.match(/^(?:trang\s*|page\s*)?(\d{1,2})\s*\/\s*(\d{1,2})$/);
        if (m) {
          const cur = Number.parseInt(m[1], 10);
          const total = Number.parseInt(m[2], 10);
          if (cur >= 1 && total >= 2 && cur <= total) {
            pageFraction = { current: cur, total };
            if (cur > 1) {
              isExplicitContinuation = true;
            }
          }
        }
      }
    }
  }

  return { isExplicitContinuation, pageFraction };
}

/**
 * Phân tích thông tin sơ bộ trên một trang PDF.
 */
export function analyzePdfPage(page: ExtractedPdfPage): AnalyzedPdfPage {
  const invoiceNumber = extractInvoiceNumber(page.lines);
  const invoiceSymbol = extractInvoiceSymbol(page.lines);
  const invoiceDate = extractInvoiceDate(page.lines);
  const { sellerTaxCode, buyerName, buyerTaxCode } = extractBuyerInfo(page.lines);
  const { totalAmount, preTaxAmount, vatAmount } = extractAmounts(page.lines);
  const { isExplicitContinuation, pageFraction } = detectContinuationAndFraction(page.lines);

  return {
    pageNumber: page.pageNumber,
    lines: page.lines,
    invoiceNumber,
    invoiceSymbol,
    sellerTaxCode,
    invoiceDate,
    buyerName,
    buyerTaxCode,
    totalAmount,
    preTaxAmount,
    vatAmount,
    isExplicitContinuation,
    pageFraction,
    hasTotals: totalAmount !== null || preTaxAmount !== null,
  };
}

/**
 * Xác định xem trang hiện tại có phải trang nối tiếp của nhóm hoá đơn trước đó hay không.
 */
function isContinuationOfGroup(
  group: AnalyzedPdfPage[],
  current: AnalyzedPdfPage
): boolean {
  const prev = group[group.length - 1];
  const first = group[0];

  // 1. Có câu chỉ thị tiếp nối rõ ràng ("Tiep theo trang truoc", "trang 2/2")
  if (current.isExplicitContinuation) {
    return true;
  }

  // 2. Có phân trang X/Y với X > 1 (vd: 2/2, 2/3, 3/3)
  if (current.pageFraction && current.pageFraction.current > 1) {
    return true;
  }

  // 3. Trang trước có phân trang chưa kết thúc (vd: 1/2) và trang hiện tại không phải trang 1 của HĐ mới
  if (
    prev.pageFraction &&
    prev.pageFraction.current < prev.pageFraction.total &&
    (!current.pageFraction || current.pageFraction.current > 1)
  ) {
    return true;
  }

  // 4. Cùng số hoá đơn (khác rỗng) với nhóm hiện tại
  const groupInvNo = normalizeInvoiceNo(
    group.find((p) => p.invoiceNumber)?.invoiceNumber || ''
  );
  const curInvNo = normalizeInvoiceNo(current.invoiceNumber);
  if (groupInvNo && curInvNo && groupInvNo === curInvNo) {
    const groupSymbol = group.find((p) => p.invoiceSymbol)?.invoiceSymbol || '';
    if (!groupSymbol || !current.invoiceSymbol || groupSymbol === current.invoiceSymbol) {
      return true;
    }
  }

  // 5. Trường hợp hoá đơn tràn trang mà trang sau để trống ô "Số:" (như bản nháp/MISA trang 2/2):
  // Nhóm trước chưa có dòng tổng tiền thanh toán, trang hiện tại không có số hoá đơn mới
  // và trùng Tên đơn vị hoặc Mã số thuế người mua (hoặc có dòng Tổng tiền kết thúc hoá đơn)
  const groupHasTotals = group.some((p) => p.hasTotals);
  if (!groupHasTotals && !curInvNo) {
    const sameTax =
      Boolean(first.buyerTaxCode) &&
      Boolean(current.buyerTaxCode) &&
      first.buyerTaxCode === current.buyerTaxCode;
    const sameBuyer =
      Boolean(first.buyerName) &&
      Boolean(current.buyerName) &&
      normalizeVietnamese(first.buyerName) === normalizeVietnamese(current.buyerName);

    if (sameTax || sameBuyer || current.hasTotals) {
      return true;
    }
  }

  return false;
}

/**
 * Gom danh sách các trang PDF thành các nhóm hoá đơn độc lập,
 * sau đó hợp nhất trường thông tin từ từng nhóm thành DraftInvoice.
 */
export function parsePagesIntoDraftInvoices(
  pages: ExtractedPdfPage[],
  options: {
    sourceFileName: string;
    fileIndex: number;
    defaultAddedAt?: string;
    existingNormalizedNumbers?: Set<string>;
  }
): DraftInvoice[] {
  if (pages.length === 0) return [];

  const analyzedPages = pages.map(analyzePdfPage);
  const groups: AnalyzedPdfPage[][] = [];

  for (const page of analyzedPages) {
    if (groups.length === 0) {
      groups.push([page]);
      continue;
    }

    const lastGroup = groups[groups.length - 1];
    if (isContinuationOfGroup(lastGroup, page)) {
      lastGroup.push(page);
    } else {
      groups.push([page]);
    }
  }

  const addedAt = options.defaultAddedAt || new Date().toISOString();
  const seenInBatch = new Set<string>();

  return groups.map((group) => {
    const invoiceNumber = group.find((p) => p.invoiceNumber)?.invoiceNumber || '';
    const invoiceSymbol = group.find((p) => p.invoiceSymbol)?.invoiceSymbol || '';
    const sellerTaxCode = group.find((p) => p.sellerTaxCode)?.sellerTaxCode || '';
    const invoiceDate = group.find((p) => p.invoiceDate)?.invoiceDate;
    const buyerName = group.find((p) => p.buyerName)?.buyerName || '';
    const buyerTaxCode = group.find((p) => p.buyerTaxCode)?.buyerTaxCode || '';

    // Tổng tiền luôn ưu tiên lấy từ trang cuối cùng có dữ liệu trong nhóm hoá đơn
    const reversed = [...group].reverse();
    const totalAmount = reversed.find((p) => p.totalAmount !== null)?.totalAmount ?? 0;
    const preTaxAmount = reversed.find((p) => p.preTaxAmount !== null)?.preTaxAmount ?? undefined;
    const vatAmount = reversed.find((p) => p.vatAmount !== null)?.vatAmount ?? undefined;

    const warnings: string[] = [];
    if (!invoiceNumber) {
      warnings.push('Không tìm thấy số hoá đơn (cần nhập tay)');
    }
    if (!buyerName) {
      warnings.push('Không tìm thấy tên người mua / đơn vị');
    }
    if (!totalAmount || totalAmount <= 0) {
      warnings.push('Chưa đọc được tổng tiền thanh toán');
    }

    const normNo = normalizeInvoiceNo(invoiceNumber);
    let isDuplicate = false;
    let duplicateScope: 'existing' | 'in_batch' | undefined;
    if (normNo) {
      if (options.existingNormalizedNumbers?.has(normNo)) {
        isDuplicate = true;
        duplicateScope = 'existing';
        warnings.push('Số hoá đơn đã tồn tại trong danh sách của bạn');
      } else if (seenInBatch.has(normNo)) {
        isDuplicate = true;
        duplicateScope = 'in_batch';
        warnings.push('Trùng số hoá đơn ngay trong đợt tải lên này');
      }
      seenInBatch.add(normNo);
    }

    let confidence: DraftConfidence = 'high';
    if (!invoiceNumber || totalAmount <= 0) {
      confidence = 'low';
    } else if (!buyerName || warnings.length > 0) {
      confidence = 'medium';
    }

    return {
      tempId: generateId(),
      invoiceNumber,
      invoiceSymbol,
      sellerTaxCode,
      buyerName,
      buyerTaxCode,
      totalAmount,
      preTaxAmount,
      vatAmount,
      invoiceDate,
      accountingMonth: deriveAccountingMonth(invoiceDate, addedAt),
      addedAt,
      sourceFileName: options.sourceFileName,
      sourcePages: group.map((p) => p.pageNumber),
      fileIndex: options.fileIndex,
      confidence,
      warnings,
      isDuplicate,
      duplicateScope,
      rawSnippet: group[0].lines.slice(0, 8).join('\n'),
      // Tự động bỏ chọn hoá đơn trùng số để tránh cộng doanh số hai lần
      selected: !isDuplicate,
    };
  });
}
