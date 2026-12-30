'use server';

import { z } from 'zod';
import type { Invoice } from '@/types/invoice';
import type { Database } from '@/types/database';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import { recordSecurityEventSafe } from '@/lib/config/security-log';
import { fetchLatestPlanSnapshot } from './bootstrap';
import {
  accountingMonthToPeriodDate,
  mapDatabaseError,
  mapInvoiceRowToInvoice,
} from './mappers';
import type { DataActionResult, PlanSnapshot } from './types';

const monthStringSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ hoá đơn phải theo định dạng YYYY-MM.');

const createInvoiceItemSchema = z.object({
  invoiceNumber: z.string().trim().min(1, 'Thiếu số hoá đơn.').max(64),
  invoiceSymbol: z.string().trim().max(40).optional(),
  sellerTaxCode: z.string().trim().max(30).optional(),
  buyerName: z.string().trim().max(300).default(''),
  buyerTaxCode: z.string().trim().max(30).optional(),
  totalAmount: z.number().finite(),
  preTaxAmount: z.number().finite().optional(),
  vatAmount: z.number().finite().optional(),
  invoiceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  accountingMonth: monthStringSchema,
  addedAt: z.string().optional(),
  sourceFileName: z.string().trim().max(260).optional(),
  sourcePages: z.array(z.number().int().positive()).max(500).optional(),
  note: z.string().trim().max(1000).optional(),
  isManual: z.boolean().optional(),
});

const createInvoicesBatchSchema = z
  .array(createInvoiceItemSchema)
  .min(1, 'Chưa có hoá đơn nào để lưu.')
  .max(500, 'Tối đa 500 hoá đơn mỗi lần gửi.');

const updateInvoiceSchema = z.object({
  id: z.uuid('Mã hoá đơn không hợp lệ.'),
  invoiceNumber: z.string().trim().min(1).max(64).optional(),
  invoiceSymbol: z.string().trim().max(40).optional(),
  sellerTaxCode: z.string().trim().max(30).optional(),
  buyerName: z.string().trim().max(300).optional(),
  buyerTaxCode: z.string().trim().max(30).optional(),
  totalAmount: z.number().finite().optional(),
  preTaxAmount: z.number().finite().nullable().optional(),
  vatAmount: z.number().finite().nullable().optional(),
  invoiceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  accountingMonth: monthStringSchema.optional(),
  addedAt: z.string().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
});

const deleteInvoicesSchema = z.array(z.uuid()).min(1).max(500);

const bulkChangeMonthSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
  targetMonth: monthStringSchema,
});

export type CreateInvoiceInput = z.input<typeof createInvoiceItemSchema>;

export async function createInvoicesAction(
  items: CreateInvoiceInput[]
): Promise<
  DataActionResult<{
    addedCount: number;
    skippedDuplicates: number;
    invoices: Invoice[];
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

  const parsed = createInvoicesBatchSchema.safeParse(items);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      code: 'VALIDATION',
      error: flat.formErrors[0] || 'Dữ liệu hoá đơn chưa hợp lệ.',
    };
  }

  const rowsPayload = parsed.data.map((item) => ({
    serial: item.invoiceSymbol || '',
    number: item.invoiceNumber,
    seller_tax_code: item.sellerTaxCode || '',
    buyer_name: item.buyerName,
    buyer_tax_code: item.buyerTaxCode || null,
    issued_on: item.invoiceDate || null,
    period: accountingMonthToPeriodDate(item.accountingMonth),
    amount_before_vat:
      item.preTaxAmount !== undefined ? Math.round(item.preTaxAmount) : null,
    vat_amount: item.vatAmount !== undefined ? Math.round(item.vatAmount) : null,
    total_amount: Math.round(item.totalAmount),
    source_file:
      item.sourceFileName || (item.isManual ? 'Nhập thủ công' : 'PDF'),
    source_pages: item.sourcePages ?? null,
    note: item.note || null,
    is_manual: Boolean(item.isManual),
    added_at: item.addedAt || new Date().toISOString(),
  }));

  const supabase = await createSupabaseServerClient();
  const { data: addedCount, error } = await supabase.rpc('create_invoices', {
    p_rows: rowsPayload,
  });

  if (error) {
    const mapped = mapDatabaseError(error);
    if (mapped.code === 'INVOICE_CLAIMED') {
      void recordSecurityEventSafe('invoice_claim_rejected', claims.userId, {
        batch_size: rowsPayload.length,
      });
    }
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  const added = Number(addedCount ?? 0);
  const [invoicesRes, plan] = await Promise.all([
    supabase
      .from('invoices')
      .select('*')
      .eq('user_id', claims.userId)
      .order('added_at', { ascending: false })
      .order('created_at', { ascending: false }),
    fetchLatestPlanSnapshot(claims.userId),
  ]);

  return {
    ok: true,
    data: {
      addedCount: added,
      skippedDuplicates: Math.max(0, parsed.data.length - added),
      invoices: (invoicesRes.data ?? []).map(mapInvoiceRowToInvoice),
      plan,
    },
  };
}

export async function updateInvoiceAction(
  input: z.input<typeof updateInvoiceSchema>
): Promise<DataActionResult<{ invoice: Invoice }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = updateInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Thông tin cập nhật hoá đơn chưa hợp lệ.',
    };
  }

  const d = parsed.data;
  const updatePatch: Database['public']['Tables']['invoices']['Update'] = {};
  if (d.invoiceNumber !== undefined) updatePatch.number = d.invoiceNumber;
  if (d.invoiceSymbol !== undefined) updatePatch.serial = d.invoiceSymbol;
  if (d.sellerTaxCode !== undefined) updatePatch.seller_tax_code = d.sellerTaxCode;
  if (d.buyerName !== undefined) updatePatch.buyer_name = d.buyerName;
  if (d.buyerTaxCode !== undefined) updatePatch.buyer_tax_code = d.buyerTaxCode || null;
  if (d.totalAmount !== undefined) updatePatch.total_amount = Math.round(d.totalAmount);
  if (d.preTaxAmount !== undefined) {
    updatePatch.amount_before_vat =
      d.preTaxAmount === null ? null : Math.round(d.preTaxAmount);
  }
  if (d.vatAmount !== undefined) {
    updatePatch.vat_amount = d.vatAmount === null ? null : Math.round(d.vatAmount);
  }
  if (d.invoiceDate !== undefined) updatePatch.issued_on = d.invoiceDate || null;
  if (d.accountingMonth !== undefined) {
    updatePatch.period = accountingMonthToPeriodDate(d.accountingMonth);
  }
  if (d.addedAt !== undefined) updatePatch.added_at = d.addedAt;
  if (d.note !== undefined) updatePatch.note = d.note || null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('invoices')
    .update(updatePatch)
    .eq('id', d.id)
    .eq('user_id', claims.userId)
    .select('*')
    .single();

  if (error || !data) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  return {
    ok: true,
    data: { invoice: mapInvoiceRowToInvoice(data) },
  };
}

export async function deleteInvoicesAction(
  ids: string[]
): Promise<DataActionResult<{ deletedIds: string[] }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = deleteInvoicesSchema.safeParse(ids);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Danh sách hoá đơn cần xoá không hợp lệ.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from('invoices')
    .delete()
    .in('id', parsed.data)
    .eq('user_id', claims.userId);

  if (error) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  return {
    ok: true,
    data: { deletedIds: parsed.data },
  };
}

export async function bulkChangeMonthAction(
  ids: string[],
  targetMonth: string
): Promise<DataActionResult<{ updatedIds: string[]; targetMonth: string }>> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    };
  }

  const parsed = bulkChangeMonthSchema.safeParse({ ids, targetMonth });
  if (!parsed.success) {
    return {
      ok: false,
      code: 'VALIDATION',
      error: 'Kỳ tháng mục tiêu hoặc danh sách hoá đơn không hợp lệ.',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from('invoices')
    .update({ period: accountingMonthToPeriodDate(parsed.data.targetMonth) })
    .in('id', parsed.data.ids)
    .eq('user_id', claims.userId);

  if (error) {
    const mapped = mapDatabaseError(error);
    return { ok: false, code: mapped.code, error: mapped.error };
  }

  return {
    ok: true,
    data: { updatedIds: parsed.data.ids, targetMonth: parsed.data.targetMonth },
  };
}
