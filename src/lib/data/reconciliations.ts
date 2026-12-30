'use server';

import zlib from 'node:zlib';
import { z } from 'zod';
import type { AmountCompareMode, Invoice } from '@/types/invoice';
import type {
  ParsedExcelRow,
  ParsedSheetData,
  ReconciliationItem,
  ReconciliationResult,
  ReconciliationStatus,
  ReconciliationSummarySnapshot,
} from '@/types/reconciliation';
import { reconcileInvoicesWithExcel } from '@/lib/excel/reconciler';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import { fetchLatestPlanSnapshot } from './bootstrap';
import {
  accountingMonthToPeriodDate,
  mapDatabaseError,
  mapInvoiceRowToInvoice,
  mapReconciliationRowToSnapshot,
  periodDateToAccountingMonth,
} from './mappers';
import type { DataActionResult, PlanSnapshot } from './types';

const compactExcelRowSchema = z.object({
  excelRowNumber: z.number().int().positive(),
  invoiceNumberRaw: z.string().max(120),
  normalizedInvoiceNo: z.string().max(120),
  owner: z.string().max(200),
  secondaryOwner: z.string().max(200).optional().default(''),
  afterVatAmount: z.number().finite().nullable(),
  beforeVatAmount: z.number().finite().nullable(),
  customer: z.string().max(400),
  dateText: z.string().max(80).optional().default(''),
});

const runReconcileSchema = z.object({
  accountingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  fileName: z.string().trim().min(1).max(260),
  fileHash: z.string().trim().min(8).max(128),
  sheetName: z.string().trim().min(1).max(120),
  hasOwnerColumn: z.boolean(),
  selectedOwners: z.array(z.string().max(200)).max(100),
  compareMode: z.enum(['after_vat', 'before_vat']),
  checkAmountMismatch: z.boolean(),
  amountTolerance: z.number().int().min(0).max(1_000_000_000),
  rows: z.array(compactExcelRowSchema).max(25000).optional(),
  rowsGzipBase64: z.string().max(8_000_000).optional(),
});

const checkExistingSchema = z.object({
  accountingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  fileHash: z.string().trim().min(8).max(128),
  sheetName: z.string().trim().min(1).max(120),
});

const saveSnapshotSchema = z.object({
  accountingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  excelFileName: z.string().trim().min(1).max(260),
  fileHash: z.string().trim().min(8).max(128),
  sheetName: z.string().trim().min(1).max(120),
  selectedOwners: z.array(z.string()).max(100),
  counts: z.object({
    totalMyInvoices: z.number().int().min(0),
    matched: z.number().int().min(0),
    wrongOwner: z.number().int().min(0),
    amountMismatch: z.number().int().min(0),
    missingInExcel: z.number().int().min(0),
    extraInExcel: z.number().int().min(0),
    duplicateInExcel: z.number().int().min(0),
  }),
  myTotalAmount: z.number().finite(),
  excelOwnerTotalAmount: z.number().finite(),
});

export type CompactExcelRowInput = z.input<typeof compactExcelRowSchema>;

function decodeRowsPayload(
  rows?: z.output<typeof compactExcelRowSchema>[],
  rowsGzipBase64?: string
): ParsedExcelRow[] | null {
  let rawList: z.output<typeof compactExcelRowSchema>[] | null = null;

  if (rowsGzipBase64) {
    try {
      const compressed = Buffer.from(rowsGzipBase64, 'base64');
      const unzipped = zlib.gunzipSync(compressed).toString('utf8');
      const parsedJson = JSON.parse(unzipped);
      const checked = z.array(compactExcelRowSchema).max(25000).safeParse(parsedJson);
      if (!checked.success) return null;
      rawList = checked.data;
    } catch {
      return null;
    }
  } else if (rows) {
    rawList = rows;
  }

  if (!rawList) return null;

  return rawList.map((r) => ({
    excelRowNumber: r.excelRowNumber,
    displayCells: [],
    invoiceNumberRaw: r.invoiceNumberRaw,
    normalizedInvoiceNo: r.normalizedInvoiceNo,
    owner: r.owner,
    secondaryOwner: r.secondaryOwner || '',
    afterVatAmount: r.afterVatAmount,
    beforeVatAmount: r.beforeVatAmount,
    customer: r.customer,
    dateText: r.dateText || '',
  }));
}

/**
 * Kiểm tra trước xem tổ hợp (kỳ, file_hash, sheet_name) đã từng đối chiếu hay chưa
 * để báo rõ cho người dùng Free có tốn 1 lượt mới hay không.
 */
export async function checkExistingReconciliationAction(input: {
  accountingMonth: string;
  fileHash: string;
  sheetName: string;
}): Promise<DataActionResult<{ exists: boolean; reconciliationId: string | null }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = checkExistingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: 'VALIDATION', error: 'Tham số kiểm tra không hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('reconciliations')
    .select('id')
    .eq('user_id', claims.userId)
    .eq('period', accountingMonthToPeriodDate(parsed.data.accountingMonth))
    .eq('file_hash', parsed.data.fileHash)
    .eq('sheet_name', parsed.data.sheetName)
    .maybeSingle();

  return {
    ok: true,
    data: {
      exists: Boolean(data?.id),
      reconciliationId: data?.id ?? null,
    },
  };
}

/**
 * Chạy phép đối chiếu hoàn toàn trên máy chủ và tự động lưu qua save_reconciliation().
 * - Chỉ lưu các dòng kết quả (không lưu cả sheet Excel vì chứa dữ liệu người khác).
 * - Tổ hợp đã tồn tại: cập nhật lại kết quả, KHÔNG trừ lượt.
 * - Tổ hợp mới mà Free đã dùng 2: từ chối QUOTA_RECONCILIATIONS, không trả kết quả.
 */
export async function runServerReconciliationAction(
  input: z.input<typeof runReconcileSchema>
): Promise<
  DataActionResult<{
    reconciliationId: string;
    result: ReconciliationResult;
    reconciliationHistory: ReconciliationSummarySnapshot[];
    plan: PlanSnapshot;
    usedNewCredit: boolean;
  }>
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = runReconcileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Dữ liệu đầu vào đối chiếu chưa hợp lệ.',
    };
  }

  const d = parsed.data;
  const excelRows = decodeRowsPayload(d.rows, d.rowsGzipBase64);
  if (!excelRows) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Không thể giải mã dữ liệu dòng của sheet Excel.',
    };
  }

  const periodDate = accountingMonthToPeriodDate(d.accountingMonth);
  const supabase = await createSupabaseServerClient();

  // 1. Đọc danh sách hoá đơn thực tế của user trong kỳ và kiểm tra xem tổ hợp đã tồn tại chưa
  const [invoicesRes, existingRes] = await Promise.all([
    supabase
      .from('invoices')
      .select('*')
      .eq('user_id', claims.userId)
      .eq('period', periodDate)
      .order('added_at', { ascending: false }),
    supabase
      .from('reconciliations')
      .select('id')
      .eq('user_id', claims.userId)
      .eq('period', periodDate)
      .eq('file_hash', d.fileHash)
      .eq('sheet_name', d.sheetName)
      .maybeSingle(),
  ]);

  if (invoicesRes.error) {
    const mapped = mapDatabaseError(invoicesRes.error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  const myInvoices: Invoice[] = (invoicesRes.data ?? []).map(mapInvoiceRowToInvoice);
  const wasExisting = Boolean(existingRes.data?.id);

  // 2. Chạy chính xác engine reconcileInvoicesWithExcel trên máy chủ
  const syntheticSheet: ParsedSheetData = {
    sheetName: d.sheetName,
    displayMatrix: [],
    rawMatrix: [],
    headers: [],
    mapping: {
      headerRowIndex: 0,
      invoiceNumberCol: 0,
      ownerCol: d.hasOwnerColumn ? 1 : null,
      secondaryOwnerCol: null,
      afterVatCol: 2,
      beforeVatCol: 3,
      customerCol: 4,
      dateCol: 5,
    },
    rows: excelRows,
    uniqueOwners: [],
  };

  const result = reconcileInvoicesWithExcel({
    accountingMonth: d.accountingMonth,
    myInvoices,
    sheetData: syntheticSheet,
    selectedOwners: d.selectedOwners,
    compareMode: d.compareMode,
    checkAmountMismatch: d.checkAmountMismatch,
    amountTolerance: d.amountTolerance,
  });

  // 3. Chuyển các dòng kết quả (không lưu toàn bộ sheet gốc) sang payload cho save_reconciliation
  const dbItems = result.items.map((item) => ({
    invoice_id: item.invoice?.id ?? null,
    invoice_number: item.invoiceNumberDisplay || null,
    normalized_invoice_no: item.normalizedInvoiceNo || null,
    status: item.status,
    pdf_amount:
      item.expectedAmount !== undefined ? Math.round(item.expectedAmount) : null,
    excel_amount:
      item.actualExcelAmount !== undefined ? Math.round(item.actualExcelAmount) : null,
    amount_diff: item.amountDiff !== undefined ? Math.round(item.amountDiff) : null,
    excel_row: item.excelRow?.excelRowNumber ?? null,
    excel_owner: item.excelRow?.owner || null,
    excel_buyer: item.excelRow?.customer || null,
    duplicate_excel_rows: item.duplicateExcelRows
      ? item.duplicateExcelRows.map((r) => ({
          excelRowNumber: r.excelRowNumber,
          invoiceNumberRaw: r.invoiceNumberRaw,
          normalizedInvoiceNo: r.normalizedInvoiceNo,
          owner: r.owner,
          afterVatAmount: r.afterVatAmount,
          beforeVatAmount: r.beforeVatAmount,
          customer: r.customer,
          dateText: r.dateText,
        }))
      : null,
    reason: item.reason || null,
    note: null,
  }));

  const { data: recId, error: saveError } = await supabase.rpc('save_reconciliation', {
    p_period: periodDate,
    p_file_name: d.fileName,
    p_file_hash: d.fileHash,
    p_sheet_name: d.sheetName,
    p_settings: {
      selectedOwners: d.selectedOwners,
      compareMode: d.compareMode,
      checkAmountMismatch: d.checkAmountMismatch,
      amountTolerance: d.amountTolerance,
      hasOwnerColumn: d.hasOwnerColumn,
    },
    p_totals: {
      counts: {
        totalMyInvoices: result.counts.totalMyInvoices,
        matched: result.counts.matched,
        wrongOwner: result.counts.wrongOwner,
        amountMismatch: result.counts.amountMismatch,
        missingInExcel: result.counts.missingInExcel,
        extraInExcel: result.counts.extraInExcel,
        duplicateInExcel: result.counts.duplicateInExcel,
      },
      myTotalAmount: Math.round(result.myTotalAmount),
      excelOwnerTotalAmount: Math.round(result.excelOwnerTotalAmount),
    },
    p_items: dbItems,
  });

  if (saveError || !recId) {
    const mapped = mapDatabaseError(saveError);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  const [historyRes, plan] = await Promise.all([
    supabase
      .from('reconciliations')
      .select('*')
      .eq('user_id', claims.userId)
      .order('updated_at', { ascending: false })
      .limit(60),
    fetchLatestPlanSnapshot(claims.userId),
  ]);

  return {
    ok: true,
    data: {
      reconciliationId: String(recId),
      result,
      reconciliationHistory: (historyRes.data ?? []).map(mapReconciliationRowToSnapshot),
      plan,
      usedNewCredit: !wasExisting,
    },
  };
}

/**
 * Xem lại một bản đối chiếu đã lưu từ lịch sử (miễn phí, không trừ lượt).
 * RLS tự động áp giới hạn lịch sử (plans.history_months) cho tài khoản Free.
 */
export async function loadSavedReconciliationAction(
  reconciliationId: string
): Promise<
  DataActionResult<{
    reconciliationId: string;
    fileName: string;
    checkedAt: string;
    result: ReconciliationResult;
  }>
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  if (!z.uuid().safeParse(reconciliationId).success) {
    return { ok: false, code: 'VALIDATION', error: 'Mã kết quả đối chiếu không hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const [recRes, itemsRes] = await Promise.all([
    supabase
      .from('reconciliations')
      .select('*')
      .eq('id', reconciliationId)
      .eq('user_id', claims.userId)
      .maybeSingle(),
    supabase
      .from('reconciliation_items')
      .select('*')
      .eq('reconciliation_id', reconciliationId)
      .eq('user_id', claims.userId),
  ]);

  if (recRes.error || !recRes.data) {
    return {
      ok: false,
      code: 'UNKNOWN',
      error: 'Không tìm thấy bản đối chiếu hoặc bản ghi nằm ngoài giới hạn lịch sử của gói hiện tại.',
    };
  }

  const rec = recRes.data;
  const itemRows = itemsRes.data ?? [];
  const invoiceIds = Array.from(
    new Set(itemRows.map((r) => r.invoice_id).filter((id): id is string => Boolean(id)))
  );

  const invoiceMap = new Map<string, Invoice>();
  if (invoiceIds.length > 0) {
    const { data: invRows } = await supabase
      .from('invoices')
      .select('*')
      .in('id', invoiceIds)
      .eq('user_id', claims.userId);
    for (const row of invRows ?? []) {
      invoiceMap.set(row.id, mapInvoiceRowToInvoice(row));
    }
  }

  const snap = mapReconciliationRowToSnapshot(rec);
  const settingsObj =
    rec.settings && typeof rec.settings === 'object' && !Array.isArray(rec.settings)
      ? (rec.settings as Record<string, unknown>)
      : {};
  const compareMode: AmountCompareMode =
    settingsObj.compareMode === 'before_vat' ? 'before_vat' : 'after_vat';

  const excelRowStatusMap: Record<number, ReconciliationStatus> = {};
  const items: ReconciliationItem[] = itemRows.map((row) => {
    const status = row.status as ReconciliationStatus;
    const inv = row.invoice_id ? invoiceMap.get(row.invoice_id) : undefined;
    let excelRow: ParsedExcelRow | undefined;

    if (row.excel_row !== null) {
      excelRowStatusMap[row.excel_row] = status;
      excelRow = {
        excelRowNumber: row.excel_row,
        displayCells: [],
        invoiceNumberRaw: row.invoice_number || '',
        normalizedInvoiceNo: row.normalized_invoice_no || '',
        owner: row.excel_owner || '',
        secondaryOwner: '',
        afterVatAmount: compareMode === 'after_vat' ? row.excel_amount : null,
        beforeVatAmount: compareMode === 'before_vat' ? row.excel_amount : null,
        customer: row.excel_buyer || '',
        dateText: '',
      };
    }

    let duplicateExcelRows: ParsedExcelRow[] | undefined;
    if (Array.isArray(row.duplicate_excel_rows)) {
      duplicateExcelRows = (row.duplicate_excel_rows as Array<Record<string, unknown>>).map(
        (d) => ({
          excelRowNumber: Number(d.excelRowNumber) || 0,
          displayCells: [],
          invoiceNumberRaw: String(d.invoiceNumberRaw || ''),
          normalizedInvoiceNo: String(d.normalizedInvoiceNo || ''),
          owner: String(d.owner || ''),
          secondaryOwner: '',
          afterVatAmount: d.afterVatAmount !== null ? Number(d.afterVatAmount) : null,
          beforeVatAmount: d.beforeVatAmount !== null ? Number(d.beforeVatAmount) : null,
          customer: String(d.customer || ''),
          dateText: String(d.dateText || ''),
        })
      );
    }

    return {
      key: `saved-${row.id}`,
      status,
      invoiceNumberDisplay: row.invoice_number || inv?.invoiceNumber || '',
      normalizedInvoiceNo: row.normalized_invoice_no || '',
      invoice: inv,
      excelRow,
      duplicateExcelRows,
      expectedAmount: row.pdf_amount !== null ? Number(row.pdf_amount) : undefined,
      actualExcelAmount: row.excel_amount !== null ? Number(row.excel_amount) : undefined,
      amountDiff: row.amount_diff !== null ? Number(row.amount_diff) : undefined,
      reason: row.reason || '',
    };
  });

  const result: ReconciliationResult = {
    accountingMonth: periodDateToAccountingMonth(rec.period),
    sheetName: rec.sheet_name,
    selectedOwners: snap.selectedOwners,
    compareMode,
    items,
    counts: snap.counts,
    myTotalAmount: snap.myTotalAmount,
    excelOwnerTotalAmount: snap.excelOwnerTotalAmount,
    excelRowStatusMap,
  };

  return {
    ok: true,
    data: {
      reconciliationId: rec.id,
      fileName: rec.file_name,
      checkedAt: rec.updated_at || rec.created_at,
      result,
    },
  };
}

/**
 * Giữ tương thích với AppDataContext khi cần cập nhật nhanh snapshot.
 */
export async function saveReconciliationSnapshotAction(
  input: z.input<typeof saveSnapshotSchema>
): Promise<
  DataActionResult<{
    reconciliationId: string;
    reconciliationHistory: ReconciliationSummarySnapshot[];
    plan: PlanSnapshot;
  }>
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = saveSnapshotSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Dữ liệu kết quả đối chiếu không hợp lệ.',
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data: recId, error } = await supabase.rpc('save_reconciliation', {
    p_period: accountingMonthToPeriodDate(d.accountingMonth),
    p_file_name: d.excelFileName,
    p_file_hash: d.fileHash,
    p_sheet_name: d.sheetName,
    p_settings: { selectedOwners: d.selectedOwners },
    p_totals: {
      counts: d.counts,
      myTotalAmount: Math.round(d.myTotalAmount),
      excelOwnerTotalAmount: Math.round(d.excelOwnerTotalAmount),
    },
    p_items: [],
  });

  if (error || !recId) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  const [historyRes, plan] = await Promise.all([
    supabase
      .from('reconciliations')
      .select('*')
      .eq('user_id', claims.userId)
      .order('updated_at', { ascending: false })
      .limit(60),
    fetchLatestPlanSnapshot(claims.userId),
  ]);

  return {
    ok: true,
    data: {
      reconciliationId: String(recId),
      reconciliationHistory: (historyRes.data ?? []).map(mapReconciliationRowToSnapshot),
      plan,
    },
  };
}
