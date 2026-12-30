import * as XLSX from 'xlsx';
import type {
  ExcelColumnMapping,
  ParsedExcelRow,
  ParsedSheetData,
} from '@/types/reconciliation';
import {
  normalizeInvoiceNo,
  normalizeVietnamese,
  parseVietnameseAmount,
} from '@/lib/utils/format';

export interface LoadedWorkbook {
  fileName: string;
  fileHash: string;
  workbook: XLSX.WorkBook;
  sheetNames: string[];
}

async function computeArrayBufferSha256(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback FNV-1a 64-bit kết hợp độ dài byte nếu không có WebCrypto
  const bytes = new Uint8Array(buffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193);
    h2 = Math.imul(h2 ^ bytes[i], 0x85ebca6b);
  }
  return `fb-${bytes.length}-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function readExcelWorkbook(file: File): Promise<LoadedWorkbook> {
  const arrayBuffer = await file.arrayBuffer();
  const [fileHash, workbook] = await Promise.all([
    computeArrayBufferSha256(arrayBuffer),
    Promise.resolve(
      XLSX.read(arrayBuffer, {
        type: 'array',
        cellDates: false,
      })
    ),
  ]);

  return {
    fileName: file.name,
    fileHash,
    workbook,
    sheetNames: workbook.SheetNames || [],
  };
}

/**
 * Nhận diện kỳ tháng ("YYYY-MM") từ tên sheet Excel (ví dụ: "102026" -> "2026-10",
 * "T09-2026" -> "2026-09", "2026-12" -> "2026-12", "Thang 10 2026" -> "2026-10").
 * Trả về null nếu tên sheet không biểu diễn một tháng cụ thể (ví dụ: "TongHop", "DS_KH").
 */
export function parseMonthFromSheetName(sheetName: string): string | null {
  const norm = normalizeVietnamese(sheetName);
  if (!norm) return null;

  const makeYm = (yearNum: number, monthNum: number): string | null => {
    if (yearNum < 2000 || yearNum > 2100) return null;
    if (monthNum < 1 || monthNum > 12) return null;
    return `${yearNum}-${String(monthNum).padStart(2, '0')}`;
  };

  // 1. Dạng 6 chữ số liền nhau: MMYYYY (vd: 102026) hoặc YYYYMM (vd: 202610)
  const compact = norm.replace(/\s+/g, '');
  const mmyyyy = compact.match(/(?:^|[^0-9])(0?[1-9]|1[0-2])(20\d{2})(?:$|[^0-9])/);
  if (mmyyyy) {
    return makeYm(Number.parseInt(mmyyyy[2], 10), Number.parseInt(mmyyyy[1], 10));
  }
  const yyyymm = compact.match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(?:$|[^0-9])/);
  if (yyyymm) {
    return makeYm(Number.parseInt(yyyymm[1], 10), Number.parseInt(yyyymm[2], 10));
  }

  // 2. Dạng YYYY[-_/. ]MM
  const yyyySepMm = norm.match(/(?:^|[^0-9])(20\d{2})\s*[-_/. ]\s*(0?[1-9]|1[0-2])(?:$|[^0-9])/);
  if (yyyySepMm) {
    return makeYm(Number.parseInt(yyyySepMm[1], 10), Number.parseInt(yyyySepMm[2], 10));
  }

  // 3. Dạng (thang|t)? MM[-_/. ]YYYY
  const mmSepYyyy = norm.match(
    /(?:^|[^0-9])(?:thang\s*|t\s*)?(0?[1-9]|1[0-2])\s*[-_/. ]\s*(20\d{2})(?:$|[^0-9])/
  );
  if (mmSepYyyy) {
    return makeYm(Number.parseInt(mmSepYyyy[2], 10), Number.parseInt(mmSepYyyy[1], 10));
  }

  // 4. Dạng T10-26, T10/26, Thang 10-26 (năm 2 chữ số)
  const shortYear = norm.match(
    /(?:^|[^0-9a-z])(?:thang\s*|t\s*)(0?[1-9]|1[0-2])\s*[-_/. ]\s*(\d{2})(?:$|[^0-9])/
  );
  if (shortYear) {
    return makeYm(2000 + Number.parseInt(shortYear[2], 10), Number.parseInt(shortYear[1], 10));
  }

  return null;
}

export interface SheetPeriodCheck {
  isMismatch: boolean;
  sheetMonth: string | null;
  suggestedSheet: string | null;
}

/**
 * Kiểm tra kỳ đang chọn có đang lệch với sheet Excel đang đối chiếu hay không.
 */
export function checkSheetPeriodMismatch(
  accountingMonth: string,
  selectedSheet: string | null,
  sheetNames: string[]
): SheetPeriodCheck {
  const suggestedSheet = suggestSheetForMonth(sheetNames, accountingMonth);
  if (!selectedSheet) {
    return { isMismatch: false, sheetMonth: null, suggestedSheet };
  }

  const sheetMonth = parseMonthFromSheetName(selectedSheet);
  const isMismatch =
    (sheetMonth !== null && sheetMonth !== accountingMonth) ||
    (suggestedSheet !== null && suggestedSheet !== selectedSheet);

  return {
    isMismatch,
    sheetMonth,
    suggestedSheet,
  };
}

export interface SheetYearGroup {
  year: number;
  sheets: Array<{ name: string; ym: string }>;
}

export interface GroupedSheets {
  suggested: string | null;
  yearGroups: SheetYearGroup[];
  otherSheets: string[];
}

/**
 * Nhóm danh sách sheet cho Modal chọn sheet:
 * - Đưa sheet gợi ý lên đầu (nếu có trong danh sách)
 * - Các sheet có tháng/năm nhóm theo năm, xếp năm mới nhất trước, tháng mới nhất trước
 * - Các sheet không phải tháng đưa vào nhóm "Khác"
 */
export function groupSheetsByYear(
  sheetNames: string[],
  suggestedSheet: string | null
): GroupedSheets {
  const suggested =
    suggestedSheet && sheetNames.includes(suggestedSheet) ? suggestedSheet : null;

  const byYear = new Map<number, Array<{ name: string; ym: string }>>();
  const otherSheets: string[] = [];

  for (const name of sheetNames) {
    const ym = parseMonthFromSheetName(name);
    if (ym) {
      const year = Number.parseInt(ym.slice(0, 4), 10);
      const list = byYear.get(year) || [];
      list.push({ name, ym });
      byYear.set(year, list);
    } else {
      otherSheets.push(name);
    }
  }

  const yearGroups: SheetYearGroup[] = Array.from(byYear.entries())
    .sort(([a], [b]) => b - a)
    .map(([year, list]) => ({
      year,
      sheets: list.sort((a, b) => b.ym.localeCompare(a.ym) || b.name.localeCompare(a.name)),
    }));

  return {
    suggested,
    yearGroups,
    otherSheets,
  };
}

/**
 * Tự động gợi ý tên sheet khớp nhất với kỳ tháng đang đối chiếu (vd: "2026-10" -> "102026", "10-2026", "T10").
 */
export function suggestSheetForMonth(
  sheetNames: string[],
  accountingMonth: string
): string | null {
  if (sheetNames.length === 0) return null;
  const [year, month] = accountingMonth.split('-');
  if (!year || !month) return sheetNames[sheetNames.length - 1];

  const mNum = String(Number.parseInt(month, 10));
  const patterns = [
    `${month}${year}`, // 102026 (đúng chuẩn file Shin Yi)
    `${month}-${year}`,
    `${month}_${year}`,
    `${month}.${year}`,
    `${year}${month}`,
    `${year}-${month}`,
    `t${month}${year}`,
    `t${mNum}-${year}`,
    `thang ${mNum} ${year}`,
    `thang ${month} ${year}`,
    `${mNum}/${year}`,
    `${month}/${year}`,
  ];

  // Tìm khớp chính xác trước
  for (const sheet of sheetNames) {
    const norm = normalizeVietnamese(sheet).replace(/\s+/g, '');
    for (const p of patterns) {
      if (norm === p.replace(/\s+/g, '')) {
        return sheet;
      }
    }
  }

  // Tìm khớp chứa chuỗi
  for (const sheet of sheetNames) {
    const norm = normalizeVietnamese(sheet);
    for (const p of patterns) {
      if (norm.includes(p)) {
        return sheet;
      }
    }
  }

  return null;
}

/**
 * Tự động dò dòng tiêu đề (Header Row) trong 30 dòng đầu của sheet và ánh xạ các cột quan trọng.
 */
export function detectHeaderAndMapping(
  displayMatrix: string[][],
  preferredOwnerColumn?: string
): ExcelColumnMapping {
  const maxScan = Math.min(displayMatrix.length, 30);
  const normPreferredOwner = preferredOwnerColumn
    ? normalizeVietnamese(preferredOwnerColumn)
    : '';

  let bestScore = -1;
  let bestMapping: ExcelColumnMapping = {
    headerRowIndex: 0,
    invoiceNumberCol: null,
    ownerCol: null,
    secondaryOwnerCol: null,
    afterVatCol: null,
    beforeVatCol: null,
    customerCol: null,
    dateCol: null,
  };

  for (let r = 0; r < maxScan; r++) {
    const row = displayMatrix[r] || [];
    const mapping: ExcelColumnMapping = {
      headerRowIndex: r,
      invoiceNumberCol: null,
      ownerCol: null,
      secondaryOwnerCol: null,
      afterVatCol: null,
      beforeVatCol: null,
      customerCol: null,
      dateCol: null,
    };

    let score = 0;

    for (let c = 0; c < row.length; c++) {
      const cellNorm = normalizeVietnamese(row[c] || '');
      if (!cellNorm) continue;

      // Cột Số hoá đơn (trọng số cao nhất)
      if (
        mapping.invoiceNumberCol === null &&
        (cellNorm.includes('so hoa don') ||
          cellNorm === 'so hd' ||
          cellNorm.includes('so hddt') ||
          cellNorm.includes('invoice no') ||
          cellNorm.includes('invoice number'))
      ) {
        mapping.invoiceNumberCol = c;
        score += 10;
        continue;
      }

      // Cột Chủ sở hữu ưu tiên theo cài đặt người dùng
      if (
        normPreferredOwner &&
        cellNorm === normPreferredOwner
      ) {
        mapping.ownerCol = c;
        score += 6;
        continue;
      }

      // Cột Chủ sở hữu / KD (vd: "Khách hàng của KD")
      if (
        mapping.ownerCol === null &&
        (cellNorm.includes('khach hang cua kd') ||
          cellNorm.includes('kinh doanh') ||
          cellNorm === 'kd' ||
          cellNorm === 'nvkd' ||
          cellNorm.includes('nv kd') ||
          cellNorm.includes('nhan vien ban') ||
          cellNorm.includes('sale'))
      ) {
        mapping.ownerCol = c;
        score += 5;
        continue;
      }

      // Cột Người phụ trách (cột nhân sự thứ 2)
      if (
        mapping.secondaryOwnerCol === null &&
        (cellNorm.includes('nguoi phu trach') || cellNorm.includes('phu trach'))
      ) {
        mapping.secondaryOwnerCol = c;
        score += 3;
        continue;
      }

      // Cột Giá trị sau VAT / Tổng thanh toán
      if (
        mapping.afterVatCol === null &&
        (cellNorm.includes('sau vat') ||
          cellNorm.includes('sau thue') ||
          cellNorm.includes('tong tien thanh toan') ||
          cellNorm.includes('tong thanh toan') ||
          cellNorm.includes('tong cong'))
      ) {
        mapping.afterVatCol = c;
        score += 5;
        continue;
      }

      // Cột Giá trị trước VAT / Doanh thu chưa thuế
      if (
        mapping.beforeVatCol === null &&
        (cellNorm.includes('truoc vat') ||
          cellNorm.includes('truoc thue') ||
          cellNorm.includes('chua vat') ||
          cellNorm.includes('tien hang'))
      ) {
        mapping.beforeVatCol = c;
        score += 4;
        continue;
      }

      // Cột Khách hàng (tránh nhầm "Khách hàng của KD" và "KH công ty")
      if (
        mapping.customerCol === null &&
        (cellNorm === 'khach hang' ||
          cellNorm.includes('ten khach hang') ||
          cellNorm.includes('don vi mua') ||
          cellNorm.includes('nguoi mua')) &&
        !cellNorm.includes('cua kd') &&
        !cellNorm.includes('cong ty')
      ) {
        mapping.customerCol = c;
        score += 4;
        continue;
      }

      // Cột Ngày/tháng/năm
      if (
        mapping.dateCol === null &&
        (cellNorm.includes('ngay/thang/nam') ||
          cellNorm.includes('ngay hoa don') ||
          cellNorm.includes('ngay hd') ||
          cellNorm === 'ngay')
      ) {
        mapping.dateCol = c;
        score += 3;
        continue;
      }

      if (cellNorm === 'stt') {
        score += 2;
      }
    }

    // Nếu chưa có ownerCol nhưng có secondaryOwnerCol -> fallback dùng secondaryOwnerCol
    if (mapping.ownerCol === null && mapping.secondaryOwnerCol !== null) {
      mapping.ownerCol = mapping.secondaryOwnerCol;
      mapping.secondaryOwnerCol = null;
    }

    if (score > bestScore && mapping.invoiceNumberCol !== null) {
      bestScore = score;
      bestMapping = mapping;
    }
  }

  return bestMapping;
}

/**
 * Trích xuất dữ liệu chuẩn hoá từ ma trận sheet và cấu hình ánh xạ cột.
 * Tách thành hàm thuần để dễ kiểm thử đơn vị (unit test).
 */
export function buildParsedSheetData(
  sheetName: string,
  displayMatrix: string[][],
  rawMatrix: unknown[][],
  overrideMapping?: Partial<ExcelColumnMapping>,
  preferredOwnerColumn?: string
): ParsedSheetData {
  const autoMapping = detectHeaderAndMapping(displayMatrix, preferredOwnerColumn);
  const mapping: ExcelColumnMapping = {
    ...autoMapping,
    ...overrideMapping,
  };

  const headerRow = displayMatrix[mapping.headerRowIndex] || [];
  const maxCols = Math.max(
    headerRow.length,
    ...displayMatrix.slice(mapping.headerRowIndex, mapping.headerRowIndex + 30).map((r) => r.length),
    1
  );

  const headers: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    const label = (headerRow[c] || '').replace(/\s+/g, ' ').trim();
    headers.push(label || `Cột ${XLSX.utils.encode_col(c)}`);
  }

  const rows: ParsedExcelRow[] = [];
  const ownerSet = new Set<string>();

  for (let r = mapping.headerRowIndex + 1; r < displayMatrix.length; r++) {
    const displayCells = displayMatrix[r] || [];
    const rawCells = rawMatrix[r] || [];

    const invCol = mapping.invoiceNumberCol;
    const invRawDisplay =
      invCol !== null && displayCells[invCol] !== undefined
        ? String(displayCells[invCol]).trim()
        : '';

    const normalizedInvoiceNo = normalizeInvoiceNo(invRawDisplay);

    // Bỏ qua các dòng không có số hoá đơn hoặc dòng tổng kết
    if (!normalizedInvoiceNo) continue;
    const normRawLabel = normalizeVietnamese(invRawDisplay);
    if (
      normRawLabel.includes('tong') ||
      normRawLabel.includes('cong') ||
      normRawLabel.includes('total') ||
      normRawLabel === 'so hoa don'
    ) {
      continue;
    }

    const owner =
      mapping.ownerCol !== null && displayCells[mapping.ownerCol] !== undefined
        ? String(displayCells[mapping.ownerCol]).replace(/\s+/g, ' ').trim()
        : '';

    const secondaryOwner =
      mapping.secondaryOwnerCol !== null && displayCells[mapping.secondaryOwnerCol] !== undefined
        ? String(displayCells[mapping.secondaryOwnerCol]).replace(/\s+/g, ' ').trim()
        : '';

    if (owner) {
      ownerSet.add(owner);
    }

    const getAmountAt = (col: number | null): number | null => {
      if (col === null) return null;
      const rawVal = rawCells[col];
      if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        return Math.round(rawVal);
      }
      return parseVietnameseAmount(displayCells[col]);
    };

    const customer =
      mapping.customerCol !== null && displayCells[mapping.customerCol] !== undefined
        ? String(displayCells[mapping.customerCol]).replace(/\s+/g, ' ').trim()
        : '';

    const dateText =
      mapping.dateCol !== null && displayCells[mapping.dateCol] !== undefined
        ? String(displayCells[mapping.dateCol]).trim()
        : '';

    rows.push({
      excelRowNumber: r + 1, // 1-based khớp số dòng trong Excel
      displayCells,
      invoiceNumberRaw: invRawDisplay,
      normalizedInvoiceNo,
      owner,
      secondaryOwner,
      afterVatAmount: getAmountAt(mapping.afterVatCol),
      beforeVatAmount: getAmountAt(mapping.beforeVatCol),
      customer,
      dateText,
    });
  }

  const uniqueOwners = Array.from(ownerSet).sort((a, b) => a.localeCompare(b, 'vi'));

  return {
    sheetName,
    displayMatrix,
    rawMatrix,
    headers,
    mapping,
    rows,
    uniqueOwners,
  };
}

/**
 * Đọc một sheet cụ thể từ workbook SheetJS thành ParsedSheetData.
 */
export function extractSheetData(
  workbook: XLSX.WorkBook,
  sheetName: string,
  overrideMapping?: Partial<ExcelColumnMapping>,
  preferredOwnerColumn?: string
): ParsedSheetData {
  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) {
    throw new Error(`Không tìm thấy sheet "${sheetName}" trong file Excel.`);
  }

  const displayMatrix = XLSX.utils
    .sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      raw: false,
      defval: '',
    })
    .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []));

  const rawMatrix = XLSX.utils
    .sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      raw: true,
      defval: null,
    })
    .map((row) => (Array.isArray(row) ? row : []));

  return buildParsedSheetData(
    sheetName,
    displayMatrix,
    rawMatrix,
    overrideMapping,
    preferredOwnerColumn
  );
}

export interface CrossSheetMatch {
  sheetName: string;
  sheetMonth: string | null;
  excelRowNumber: number;
  owner: string;
  customer: string;
  afterVatAmount: number | null;
  beforeVatAmount: number | null;
}

export interface CrossSheetSearchResult {
  searchedSheetsCount: number;
  matchesByInvoiceNo: Record<string, CrossSheetMatch[]>;
}

/**
 * Quét các sheet khác trong cùng workbook Excel để tìm các hoá đơn đang bị "thiếu trên Excel"
 * ở sheet hiện tại — giúp nhân viên kinh doanh biết ngay kế toán ghi trễ sang tháng khác hay bỏ sót.
 */
export function findMissingInvoicesInOtherSheets(
  workbook: XLSX.WorkBook,
  sheetNames: string[],
  currentSheetName: string,
  missingNormalizedNumbers: string[],
  preferredOwnerColumn?: string
): CrossSheetSearchResult {
  const targetSet = new Set(missingNormalizedNumbers.filter(Boolean));
  const matchesByInvoiceNo: Record<string, CrossSheetMatch[]> = {};

  if (targetSet.size === 0) {
    return { searchedSheetsCount: 0, matchesByInvoiceNo };
  }

  const otherSheets = sheetNames.filter((name) => name !== currentSheetName);
  let searchedSheetsCount = 0;

  for (const sheetName of otherSheets) {
    try {
      const parsed = extractSheetData(
        workbook,
        sheetName,
        undefined,
        preferredOwnerColumn
      );
      searchedSheetsCount++;
      const sheetMonth = parseMonthFromSheetName(sheetName);

      for (const row of parsed.rows) {
        if (!row.normalizedInvoiceNo || !targetSet.has(row.normalizedInvoiceNo)) continue;
        const list = matchesByInvoiceNo[row.normalizedInvoiceNo] || [];
        list.push({
          sheetName,
          sheetMonth,
          excelRowNumber: row.excelRowNumber,
          owner: row.owner,
          customer: row.customer,
          afterVatAmount: row.afterVatAmount,
          beforeVatAmount: row.beforeVatAmount,
        });
        matchesByInvoiceNo[row.normalizedInvoiceNo] = list;
      }
    } catch {
      // Bỏ qua sheet không đọc được định dạng chuẩn
    }
  }

  return {
    searchedSheetsCount,
    matchesByInvoiceNo,
  };
}
