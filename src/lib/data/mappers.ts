import { DEFAULT_SETTINGS, type AmountCompareMode, type AppSettings, type Invoice } from '@/types/invoice';
import type { ReconciliationCounts, ReconciliationSummarySnapshot } from '@/types/reconciliation';
import type { Database } from '@/types/database';
import type { DataErrorCode, PaymentOrderSummary } from './types';

type InvoiceRow = Database['public']['Tables']['invoices']['Row'];
type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type ReconciliationRow = Database['public']['Tables']['reconciliations']['Row'];
type PaymentOrderRow = Database['public']['Tables']['payment_orders']['Row'];

/**
 * Chuyển period Postgres ("YYYY-MM-01") sang accountingMonth ("YYYY-MM").
 */
export function periodDateToAccountingMonth(period: string): string {
  if (!period) return '';
  return period.slice(0, 7);
}

/**
 * Chuyển accountingMonth ("YYYY-MM") sang ngày đầu tháng ("YYYY-MM-01").
 */
export function accountingMonthToPeriodDate(accountingMonth: string): string {
  const match = accountingMonth.trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  }
  return `${match[1]}-${match[2]}-01`;
}

export function mapInvoiceRowToInvoice(row: InvoiceRow): Invoice {
  return {
    id: row.id,
    invoiceNumber: row.number,
    invoiceSymbol: row.serial || undefined,
    sellerTaxCode: row.seller_tax_code || undefined,
    buyerName: row.buyer_name,
    buyerTaxCode: row.buyer_tax_code || undefined,
    totalAmount: Number(row.total_amount),
    preTaxAmount:
      row.amount_before_vat !== null && row.amount_before_vat !== undefined
        ? Number(row.amount_before_vat)
        : undefined,
    vatAmount:
      row.vat_amount !== null && row.vat_amount !== undefined
        ? Number(row.vat_amount)
        : undefined,
    invoiceDate: row.issued_on || undefined,
    addedAt: row.added_at,
    accountingMonth: periodDateToAccountingMonth(row.period),
    sourceFileName: row.source_file || (row.is_manual ? 'Nhập thủ công' : 'PDF'),
    sourcePages: row.source_pages ?? undefined,
    note: row.note || undefined,
    isManual: row.is_manual,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProfileRowToSettings(row: ProfileRow | null): AppSettings {
  if (!row) return DEFAULT_SETTINGS;
  const compareMode: AmountCompareMode =
    row.compare_basis === 'before_vat' ? 'before_vat' : 'after_vat';

  return {
    defaultOwnerNames: Array.isArray(row.owner_names) ? row.owner_names : [],
    preferredOwnerColumn: row.owner_column || DEFAULT_SETTINGS.preferredOwnerColumn,
    amountCompareMode: compareMode,
    amountTolerance: Number.isFinite(Number(row.tolerance))
      ? Math.max(0, Number(row.tolerance))
      : DEFAULT_SETTINGS.amountTolerance,
    checkAmountMismatch: Boolean(row.check_amount),
  };
}

function parseCountsFromTotals(totals: Record<string, unknown>): ReconciliationCounts {
  const countsObj =
    totals.counts && typeof totals.counts === 'object'
      ? (totals.counts as Record<string, unknown>)
      : totals;

  return {
    totalMyInvoices: Number(countsObj.totalMyInvoices ?? countsObj.total_my_invoices ?? 0) || 0,
    matched: Number(countsObj.matched ?? 0) || 0,
    wrongOwner: Number(countsObj.wrongOwner ?? countsObj.wrong_owner ?? 0) || 0,
    amountMismatch: Number(countsObj.amountMismatch ?? countsObj.amount_mismatch ?? 0) || 0,
    missingInExcel: Number(countsObj.missingInExcel ?? countsObj.missing_in_excel ?? 0) || 0,
    extraInExcel: Number(countsObj.extraInExcel ?? countsObj.extra_in_excel ?? 0) || 0,
    duplicateInExcel: Number(countsObj.duplicateInExcel ?? countsObj.duplicate_in_excel ?? 0) || 0,
  };
}

export function mapReconciliationRowToSnapshot(
  row: ReconciliationRow
): ReconciliationSummarySnapshot {
  const settings =
    row.settings && typeof row.settings === 'object' && !Array.isArray(row.settings)
      ? (row.settings as Record<string, unknown>)
      : {};
  const totals =
    row.totals && typeof row.totals === 'object' && !Array.isArray(row.totals)
      ? (row.totals as Record<string, unknown>)
      : {};

  const selectedOwners = Array.isArray(settings.selectedOwners)
    ? settings.selectedOwners.map(String)
    : Array.isArray(settings.owners)
      ? settings.owners.map(String)
      : [];

  return {
    id: row.id,
    accountingMonth: periodDateToAccountingMonth(row.period),
    excelFileName: row.file_name,
    sheetName: row.sheet_name,
    selectedOwners,
    checkedAt: row.updated_at || row.created_at,
    counts: parseCountsFromTotals(totals),
    myTotalAmount: Number(totals.myTotalAmount ?? totals.my_total_amount ?? 0) || 0,
    excelOwnerTotalAmount:
      Number(totals.excelOwnerTotalAmount ?? totals.excel_owner_total_amount ?? 0) || 0,
  };
}

export function mapPaymentOrderRowToSummary(row: PaymentOrderRow): PaymentOrderSummary {
  const status = (
    ['pending', 'paid', 'cancelled', 'expired', 'review'].includes(row.status)
      ? row.status
      : 'pending'
  ) as PaymentOrderSummary['status'];

  return {
    orderCode: Number(row.order_code),
    cycle: row.cycle === 'year' ? 'year' : 'month',
    listAmount: Number(row.list_amount ?? row.amount),
    discountAmount: Number(row.discount_amount ?? 0),
    amount: Number(row.amount),
    status,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    expiresAt: row.expires_at,
  };
}

/**
 * Dịch mã lỗi Postgres từ các hàm RPC/trigger sang mã lỗi chuẩn & thông điệp tiếng Việt.
 */
export function mapDatabaseError(err: { message?: string } | null | undefined): {
  code: DataErrorCode;
  error: string;
} {
  const msg = (err?.message || '').toUpperCase();

  if (msg.includes('UNAUTHENTICATED') || msg.includes('JWT')) {
    return {
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }
  if (msg.includes('ACCOUNT_LOCKED')) {
    return {
      code: 'ACCOUNT_LOCKED',
      error:
        'Tài khoản của bạn đang bị tạm khoá thao tác ghi. Bạn vẫn có thể xem, xuất sao lưu Excel hoặc gửi ticket hỗ trợ.',
    };
  }
  if (msg.includes('QUOTA_INVOICES')) {
    return {
      code: 'QUOTA_INVOICES',
      error:
        'Bạn đã vượt hạn mức hoá đơn của gói hiện tại. Hãy giảm bớt số hoá đơn chọn lưu hoặc nâng cấp lên Pro.',
    };
  }
  if (msg.includes('QUOTA_RECONCILIATIONS')) {
    return {
      code: 'QUOTA_RECONCILIATIONS',
      error:
        'Bạn đã dùng hết lượt đối chiếu của gói hiện tại. Nâng cấp Pro để đối chiếu không giới hạn.',
    };
  }
  if (msg.includes('QUOTA_DEVICE')) {
    return {
      code: 'QUOTA_DEVICE',
      error:
        'Thiết bị này đã hết suất dùng miễn phí. Tài khoản vẫn có thể nâng cấp gói Pro hoặc gửi ticket hỗ trợ.',
    };
  }
  if (msg.includes('INVOICE_CLAIMED')) {
    return {
      code: 'INVOICE_CLAIMED',
      error:
        'Một hoặc nhiều hoá đơn trong đợt này đã được sử dụng ở một tài khoản miễn phí khác. Nâng cấp Pro nếu bạn cần nhập lại hoá đơn này.',
    };
  }
  if (msg.includes('FREE_CANNOT_EDIT_INVOICE_IDENTITY')) {
    return {
      code: 'FREE_CANNOT_EDIT_INVOICE_IDENTITY',
      error:
        'Gói Free không hỗ trợ đổi Số hoá đơn, Ký hiệu hoặc MST người bán sau khi đã lưu. Bạn vẫn sửa được tên người mua, số tiền, kỳ và ghi chú.',
    };
  }

  return {
    code: 'UNKNOWN',
    error: 'Không thể xử lý yêu cầu trên máy chủ. Vui lòng thử lại.',
  };
}
