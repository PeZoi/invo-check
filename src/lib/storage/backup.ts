import * as XLSX from 'xlsx';
import { DEFAULT_SETTINGS, type AmountCompareMode, type AppSettings, type Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { saveLastBackupAt } from '@/lib/storage/adapter';
import {
  deriveAccountingMonth,
  formatDateTimeDisplay,
  generateId,
  isValidAccountingMonth,
  normalizeInvoiceNo,
  normalizeVietnamese,
  parseVietnameseAmount,
} from '@/lib/utils/format';

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  invoices: Invoice[];
  settings?: AppSettings;
  reconciliationHistory: ReconciliationSummarySnapshot[];
}

const SHEET_INVOICES = 'HoaDon';
const SHEET_HISTORY = 'LichSuDoiChieu';
const SHEET_SETTINGS = 'CaiDat';

function setTextColumnFormat(
  worksheet: XLSX.WorkSheet,
  colIndices: number[],
  rowCount: number
): void {
  for (let r = 1; r <= rowCount; r++) {
    for (const c of colIndices) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = worksheet[addr];
      if (cell && cell.v !== undefined && cell.v !== null && cell.v !== '') {
        cell.t = 's';
        cell.v = String(cell.v);
        cell.z = '@';
      }
    }
  }
}

export function downloadBackupExcel(
  payload: Omit<BackupPayload, 'version' | 'exportedAt'>
): void {
  const exportedAt = new Date().toISOString();
  const workbook = XLSX.utils.book_new();

  // 1. Sheet HoaDon
  const invoiceRows = payload.invoices.map((inv, idx) => ({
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
    'Mốc thời gian (ISO)': inv.addedAt,
    'ID hệ thống': inv.id,
    'Ngày tạo (ISO)': inv.createdAt,
    'Cập nhật (ISO)': inv.updatedAt,
  }));

  const invoiceHeaders = [
    'STT',
    'Kỳ tháng',
    'Ngày giờ thêm',
    'Số hoá đơn',
    'Ký hiệu',
    'Ngày trên hoá đơn',
    'Tên người mua / Đơn vị',
    'Mã số thuế',
    'Giá trị trước VAT',
    'Tiền thuế GTGT',
    'Tổng tiền thanh toán',
    'File nguồn',
    'Trang PDF',
    'Ghi chú',
    'Mốc thời gian (ISO)',
    'ID hệ thống',
    'Ngày tạo (ISO)',
    'Cập nhật (ISO)',
  ];

  const invoiceSheet =
    invoiceRows.length > 0
      ? XLSX.utils.json_to_sheet(invoiceRows, { header: invoiceHeaders })
      : XLSX.utils.aoa_to_sheet([invoiceHeaders]);

  // Giữ định dạng text cho Kỳ tháng (1), Số hoá đơn (3), Ký hiệu (4), Mã số thuế (7)
  setTextColumnFormat(invoiceSheet, [1, 3, 4, 7], invoiceRows.length);
  invoiceSheet['!cols'] = [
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
    { wch: 12 },
    { wch: 24 },
    { wch: 24 },
    { wch: 26 },
    { wch: 24 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(workbook, invoiceSheet, SHEET_INVOICES);

  // 2. Sheet LichSuDoiChieu
  const historyHeaders = [
    'ID',
    'Kỳ tháng',
    'Tên file Excel',
    'Tên Sheet',
    'Chủ sở hữu',
    'Thời điểm kiểm tra (ISO)',
    'Tổng HĐ của tôi',
    'Đã khớp',
    'Nhầm người khác',
    'Thiếu trên Excel',
    'Lệch số tiền',
    'Dư trên Excel',
    'Trùng trên Excel',
    'Tổng tiền của tôi',
    'Tổng tiền trên Excel',
  ];

  const historyRows = (payload.reconciliationHistory || []).map((h) => ({
    ID: h.id,
    'Kỳ tháng': h.accountingMonth,
    'Tên file Excel': h.excelFileName,
    'Tên Sheet': h.sheetName,
    'Chủ sở hữu': h.selectedOwners.join(', '),
    'Thời điểm kiểm tra (ISO)': h.checkedAt,
    'Tổng HĐ của tôi': h.counts.totalMyInvoices,
    'Đã khớp': h.counts.matched,
    'Nhầm người khác': h.counts.wrongOwner,
    'Thiếu trên Excel': h.counts.missingInExcel,
    'Lệch số tiền': h.counts.amountMismatch,
    'Dư trên Excel': h.counts.extraInExcel,
    'Trùng trên Excel': h.counts.duplicateInExcel,
    'Tổng tiền của tôi': h.myTotalAmount,
    'Tổng tiền trên Excel': h.excelOwnerTotalAmount,
  }));

  const historySheet =
    historyRows.length > 0
      ? XLSX.utils.json_to_sheet(historyRows, { header: historyHeaders })
      : XLSX.utils.aoa_to_sheet([historyHeaders]);

  setTextColumnFormat(historySheet, [1, 3], historyRows.length);
  historySheet['!cols'] = [
    { wch: 26 },
    { wch: 10 },
    { wch: 30 },
    { wch: 14 },
    { wch: 22 },
    { wch: 24 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(workbook, historySheet, SHEET_HISTORY);

  // 3. Sheet CaiDat
  const s = payload.settings || DEFAULT_SETTINGS;
  const settingsRows = [
    { 'Khoá': 'version', 'Giá trị': '1', 'Mô tả': 'Phiên bản định dạng sao lưu InvoCheck' },
    { 'Khoá': 'exportedAt', 'Giá trị': exportedAt, 'Mô tả': 'Thời điểm xuất sao lưu' },
    {
      'Khoá': 'defaultOwnerNames',
      'Giá trị': s.defaultOwnerNames.join(', '),
      'Mô tả': 'Tên chủ sở hữu mặc định trên Excel',
    },
    {
      'Khoá': 'preferredOwnerColumn',
      'Giá trị': s.preferredOwnerColumn,
      'Mô tả': 'Tên cột chủ sở hữu ưa thích',
    },
    {
      'Khoá': 'amountCompareMode',
      'Giá trị': s.amountCompareMode,
      'Mô tả': 'Chế độ so sánh tiền (after_vat | before_vat)',
    },
    {
      'Khoá': 'amountTolerance',
      'Giá trị': String(s.amountTolerance),
      'Mô tả': 'Sai số làm tròn cho phép (VNĐ)',
    },
    {
      'Khoá': 'checkAmountMismatch',
      'Giá trị': s.checkAmountMismatch ? 'true' : 'false',
      'Mô tả': 'Tự động kiểm tra lệch số tiền',
    },
  ];
  const settingsSheet = XLSX.utils.json_to_sheet(settingsRows);
  settingsSheet['!cols'] = [{ wch: 24 }, { wch: 32 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(workbook, settingsSheet, SHEET_SETTINGS);

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `invocheck-backup-${stamp}.xlsx`);
  saveLastBackupAt(exportedAt);
}

export interface RestorePreviewStats {
  incomingCount: number;
  toAdd: number;
  duplicates: number;
  toOverwrite: number;
  historyCount: number;
}

/**
 * Tính trước số hoá đơn sẽ thêm, trùng hoặc bị ghi đè khi khôi phục file sao lưu Excel.
 */
export function computeRestorePreview(
  existingInvoices: Invoice[],
  incomingPayload: BackupPayload,
  mode: 'merge' | 'replace'
): RestorePreviewStats {
  const existingIds = new Set(existingInvoices.map((i) => i.id));
  const existingMonthNo = new Set(
    existingInvoices.map((i) => `${i.accountingMonth}::${normalizeInvoiceNo(i.invoiceNumber)}`)
  );

  let duplicates = 0;
  let freshCount = 0;

  for (const inv of incomingPayload.invoices) {
    const isDup =
      existingIds.has(inv.id) ||
      existingMonthNo.has(`${inv.accountingMonth}::${normalizeInvoiceNo(inv.invoiceNumber)}`);
    if (isDup) duplicates++;
    else freshCount++;
  }

  if (mode === 'merge') {
    return {
      incomingCount: incomingPayload.invoices.length,
      toAdd: freshCount,
      duplicates,
      toOverwrite: 0,
      historyCount: incomingPayload.reconciliationHistory.length,
    };
  }

  return {
    incomingCount: incomingPayload.invoices.length,
    toAdd: freshCount,
    duplicates,
    toOverwrite: existingInvoices.length,
    historyCount: incomingPayload.reconciliationHistory.length,
  };
}

function getRowField(row: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(row);
  for (const candidate of candidates) {
    if (candidate in row && row[candidate] !== '') {
      return row[candidate];
    }
  }
  const normalizedCandidates = candidates.map(normalizeVietnamese);
  for (const [key, value] of entries) {
    if (value === '' || value === null || value === undefined) continue;
    if (normalizedCandidates.includes(normalizeVietnamese(key))) {
      return value;
    }
  }
  return undefined;
}

function parseAddedAtValue(isoRaw: unknown, displayRaw: unknown, monthRaw: unknown): string {
  if (isoRaw) {
    const str = String(isoRaw).trim();
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  if (displayRaw) {
    const str = String(displayRaw).trim();
    // Định dạng dd/mm/yyyy HH:mm
    const m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2}))?/);
    if (m) {
      const day = Number.parseInt(m[1], 10);
      const month = Number.parseInt(m[2], 10);
      const year = Number.parseInt(m[3], 10);
      const hour = m[4] ? Number.parseInt(m[4], 10) : 9;
      const min = m[5] ? Number.parseInt(m[5], 10) : 0;
      const d = new Date(year, month - 1, day, hour, min);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
    const fallbackDate = new Date(str);
    if (!Number.isNaN(fallbackDate.getTime())) return fallbackDate.toISOString();
  }

  if (monthRaw) {
    const ym = String(monthRaw).trim();
    const ymMatch = ym.match(/^(\d{4})-(\d{1,2})$/);
    if (ymMatch) {
      const y = Number.parseInt(ymMatch[1], 10);
      const mo = Number.parseInt(ymMatch[2], 10);
      return new Date(y, mo - 1, 15, 9, 0).toISOString();
    }
  }

  return new Date().toISOString();
}

function parseSourcePages(raw: unknown): number[] | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const nums = String(raw)
    .split(/[,;\s]+/)
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return nums.length > 0 ? nums : undefined;
}

export async function parseBackupExcel(file: File): Promise<BackupPayload> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', raw: true });

  // Hỗ trợ cả file backup (sheet HoaDon) lẫn file xuất danh sách hoá đơn (sheet DanhSachHoaDon)
  const invoiceSheetName =
    workbook.SheetNames.find((n) => normalizeVietnamese(n) === 'hoadon') ||
    workbook.SheetNames.find((n) => normalizeVietnamese(n) === 'danhsachhoadon') ||
    workbook.SheetNames[0];

  if (!invoiceSheetName) {
    throw new Error('File Excel không có sheet dữ liệu nào.');
  }

  const invoiceSheet = workbook.Sheets[invoiceSheetName];
  const rawInvoiceRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(invoiceSheet, {
    defval: '',
    raw: true,
  });

  // Kiểm tra sơ bộ xem sheet có đúng cột Số hoá đơn hay không (khi có dữ liệu)
  const headerMatrix = XLSX.utils.sheet_to_json<unknown[]>(invoiceSheet, { header: 1 });
  const headerRow = (headerMatrix[0] || []).map((c) => normalizeVietnamese(String(c || '')));
  const hasInvoiceHeader =
    headerRow.includes('so hoa don') ||
    headerRow.includes('so hd') ||
    headerRow.includes('invoicenumber');

  if (!hasInvoiceHeader) {
    throw new Error(
      'File Excel không đúng định dạng sao lưu InvoCheck (không tìm thấy cột "Số hoá đơn").'
    );
  }

  const nowIso = new Date().toISOString();
  const invoices: Invoice[] = [];

  for (const row of rawInvoiceRows) {
    const invNoRaw = getRowField(row, ['Số hoá đơn', 'Số hóa đơn', 'Số HĐ', 'invoiceNumber']);
    if (invNoRaw === undefined || invNoRaw === null || String(invNoRaw).trim() === '') {
      continue;
    }

    const invoiceNumber = String(invNoRaw).trim();
    const monthRaw = getRowField(row, ['Kỳ tháng', 'accountingMonth']);
    const addedAt = parseAddedAtValue(
      getRowField(row, ['Mốc thời gian (ISO)', 'addedAt']),
      getRowField(row, ['Ngày giờ thêm']),
      monthRaw
    );

    const monthStr = monthRaw ? String(monthRaw).trim() : '';
    const invoiceDateRaw = getRowField(row, [
      'Ngày trên hoá đơn',
      'Ngày trên hóa đơn',
      'Ngày hoá đơn',
      'Ngày hóa đơn',
      'invoiceDate',
    ]);
    let normalizedInvoiceDate: string | undefined;
    if (invoiceDateRaw !== undefined && invoiceDateRaw !== null && String(invoiceDateRaw).trim() !== '') {
      const rawStr = String(invoiceDateRaw).trim();
      const vnDate = rawStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (vnDate) {
        normalizedInvoiceDate = `${vnDate[3]}-${vnDate[2].padStart(2, '0')}-${vnDate[1].padStart(2, '0')}`;
      } else {
        normalizedInvoiceDate = rawStr;
      }
    }

    const accountingMonth = isValidAccountingMonth(monthStr)
      ? monthStr
      : deriveAccountingMonth(normalizedInvoiceDate, addedAt);

    const totalAmount =
      parseVietnameseAmount(
        getRowField(row, ['Tổng tiền thanh toán', 'Tổng thanh toán', 'totalAmount'])
      ) ?? 0;
    const preTaxParsed = parseVietnameseAmount(
      getRowField(row, ['Giá trị trước VAT', 'Tiền hàng', 'preTaxAmount'])
    );
    const vatParsed = parseVietnameseAmount(
      getRowField(row, ['Tiền thuế GTGT', 'Thuế GTGT', 'vatAmount'])
    );

    const idRaw = getRowField(row, ['ID hệ thống', 'ID', 'id']);
    const createdAtRaw = getRowField(row, ['Ngày tạo (ISO)', 'createdAt']);
    const updatedAtRaw = getRowField(row, ['Cập nhật (ISO)', 'updatedAt']);

    const symbolRaw = getRowField(row, ['Ký hiệu', 'invoiceSymbol']);
    const buyerTaxRaw = getRowField(row, ['Mã số thuế', 'MST', 'buyerTaxCode']);
    const buyerNameRaw = getRowField(row, ['Tên người mua / Đơn vị', 'Tên người mua', 'buyerName']);
    const sourceFileRaw = getRowField(row, ['File nguồn', 'sourceFileName']);
    const noteRaw = getRowField(row, ['Ghi chú', 'note']);

    invoices.push({
      id: idRaw ? String(idRaw).trim() : generateId(),
      invoiceNumber,
      invoiceSymbol: symbolRaw ? String(symbolRaw).trim() : undefined,
      buyerName: buyerNameRaw ? String(buyerNameRaw).trim() : '',
      buyerTaxCode: buyerTaxRaw ? String(buyerTaxRaw).trim() : undefined,
      totalAmount,
      preTaxAmount: preTaxParsed !== null ? preTaxParsed : undefined,
      vatAmount: vatParsed !== null ? vatParsed : undefined,
      invoiceDate: normalizedInvoiceDate,
      addedAt,
      accountingMonth,
      sourceFileName: sourceFileRaw ? String(sourceFileRaw).trim() : 'Khôi phục Excel',
      sourcePages: parseSourcePages(getRowField(row, ['Trang PDF', 'sourcePages'])),
      note: noteRaw ? String(noteRaw).trim() : undefined,
      createdAt: createdAtRaw ? String(createdAtRaw).trim() : nowIso,
      updatedAt: updatedAtRaw ? String(updatedAtRaw).trim() : nowIso,
    });
  }

  // Đọc Sheet LichSuDoiChieu (nếu có)
  const historySheetName = workbook.SheetNames.find(
    (n) => normalizeVietnamese(n) === 'lichsudoichieu'
  );
  const reconciliationHistory: ReconciliationSummarySnapshot[] = [];

  if (historySheetName) {
    const rawHistory = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      workbook.Sheets[historySheetName],
      { defval: '', raw: true }
    );
    for (const row of rawHistory) {
      const sheetName = String(getRowField(row, ['Tên Sheet', 'sheetName']) || '').trim();
      const accountingMonth = String(getRowField(row, ['Kỳ tháng', 'accountingMonth']) || '').trim();
      if (!sheetName || !accountingMonth) continue;

      const ownersStr = String(getRowField(row, ['Chủ sở hữu', 'selectedOwners']) || '');
      reconciliationHistory.push({
        id: String(getRowField(row, ['ID', 'id']) || '').trim() || generateId(),
        accountingMonth,
        excelFileName: String(getRowField(row, ['Tên file Excel', 'excelFileName']) || '').trim(),
        sheetName,
        selectedOwners: ownersStr
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        checkedAt:
          String(getRowField(row, ['Thời điểm kiểm tra (ISO)', 'checkedAt']) || '').trim() ||
          nowIso,
        counts: {
          totalMyInvoices: Number(getRowField(row, ['Tổng HĐ của tôi'])) || 0,
          matched: Number(getRowField(row, ['Đã khớp'])) || 0,
          wrongOwner: Number(getRowField(row, ['Nhầm người khác'])) || 0,
          missingInExcel: Number(getRowField(row, ['Thiếu trên Excel'])) || 0,
          amountMismatch: Number(getRowField(row, ['Lệch số tiền'])) || 0,
          extraInExcel: Number(getRowField(row, ['Dư trên Excel'])) || 0,
          duplicateInExcel: Number(getRowField(row, ['Trùng trên Excel'])) || 0,
        },
        myTotalAmount: parseVietnameseAmount(getRowField(row, ['Tổng tiền của tôi'])) ?? 0,
        excelOwnerTotalAmount:
          parseVietnameseAmount(getRowField(row, ['Tổng tiền trên Excel'])) ?? 0,
      });
    }
  }

  // Đọc Sheet CaiDat (nếu có)
  const settingsSheetName = workbook.SheetNames.find(
    (n) => normalizeVietnamese(n) === 'caidat'
  );
  let settings: AppSettings | undefined;
  let exportedAt = nowIso;

  if (settingsSheetName) {
    const rawSettings = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      workbook.Sheets[settingsSheetName],
      { defval: '', raw: true }
    );
    const kv = new Map<string, string>();
    for (const row of rawSettings) {
      const k = String(getRowField(row, ['Khoá', 'Khóa', 'Key', 'key']) || '').trim();
      const v = String(getRowField(row, ['Giá trị', 'Value', 'value']) ?? '').trim();
      if (k) kv.set(k, v);
    }

    if (kv.size > 0) {
      if (kv.get('exportedAt')) exportedAt = kv.get('exportedAt')!;
      const modeVal = kv.get('amountCompareMode');
      const amountCompareMode: AmountCompareMode =
        modeVal === 'before_vat' ? 'before_vat' : 'after_vat';
      const parsedTolerance = Number.parseInt(kv.get('amountTolerance') || '', 10);

      settings = {
        ...DEFAULT_SETTINGS,
        defaultOwnerNames: (kv.get('defaultOwnerNames') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        preferredOwnerColumn:
          kv.get('preferredOwnerColumn') || DEFAULT_SETTINGS.preferredOwnerColumn,
        amountCompareMode,
        amountTolerance: Number.isFinite(parsedTolerance)
          ? Math.max(0, parsedTolerance)
          : DEFAULT_SETTINGS.amountTolerance,
        checkAmountMismatch:
          kv.has('checkAmountMismatch')
            ? kv.get('checkAmountMismatch') !== 'false'
            : DEFAULT_SETTINGS.checkAmountMismatch,
      };
    }
  }

  return {
    version: 1,
    exportedAt,
    invoices,
    settings,
    reconciliationHistory,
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
  setTextColumnFormat(worksheet, [1, 3, 4, 7], rows.length);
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
