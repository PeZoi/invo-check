'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireAdminAction } from './guard';
import { revalidatePublicConfig } from '@/lib/config/public-config';
import {
  CONFIG_CACHE_TAGS,
  DEFAULT_FREE_FEATURES,
  DEFAULT_PRO_FEATURES,
  parsePlanFeatures,
  type PlanFeatures,
} from '@/lib/config/types';
import type { TicketDetailItem, TicketMessageItem } from '@/lib/support/actions';
import type { PrivacyAction, TicketCategory, TicketStatus } from '@/lib/support/constants';
import type {
  AdminOrderRow,
  AdminOverviewData,
  AdminPlanRow,
  AdminPriceRow,
  AdminUserRow,
  LimitImpactPreview,
  PaginatedResult,
} from './types';

type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const DEFAULT_EMPTY_REASON = '—';

const reasonSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : DEFAULT_EMPTY_REASON));

function mapAdminRpcError(err: { message?: string } | null | undefined): string {
  const msg = (err?.message || '').toUpperCase();
  if (msg.includes('FORBIDDEN') || msg.includes('UNAUTHENTICATED')) {
    return 'Không có quyền quản trị.';
  }
  if (msg.includes('REASON_REQUIRED')) {
    return 'Vui lòng nhập lý do thay đổi.';
  }
  if (msg.includes('USER_NOT_FOUND')) {
    return 'Không tìm thấy tài khoản người dùng.';
  }
  if (msg.includes('CANNOT_LOCK_SELF')) {
    return 'Không thể tự khoá chính tài khoản quản trị đang đăng nhập.';
  }
  if (msg.includes('ORDER_NOT_FOUND')) {
    return 'Không tìm thấy đơn hàng.';
  }
  if (msg.includes('CANNOT_CANCEL_PAID_ORDER')) {
    return 'Không thể huỷ đơn hàng đã thanh toán. Hãy dùng ghi nhận hoàn tiền.';
  }
  if (msg.includes('ONLY_PAID_ORDER_CAN_BE_REFUNDED')) {
    return 'Chỉ đơn hàng đã thanh toán mới ghi nhận hoàn tiền được.';
  }
  if (msg.includes('INVALID_REFUND_AMOUNT')) {
    return 'Số tiền hoàn phải từ 0đ đến không vượt quá thực thu của đơn.';
  }
  if (msg.includes('CANNOT_DELETE_ACTIVE_OR_PAST_PRICE')) {
    return 'Không thể xoá mức giá đã có hiệu lực; chỉ có thể tạo dòng giá mới.';
  }
  return 'Thao tác không thành công trên máy chủ. Vui lòng thử lại.';
}

// ============================================================================
// 1. TỔNG QUAN (/admin)
// ============================================================================

export async function getAdminOverviewAction(): Promise<ActionResult<AdminOverviewData>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_get_overview');
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  const root = data as Record<string, unknown>;
  const kpis = (root.kpis as Record<string, unknown>) || {};
  const actionReq = (root.action_required as Record<string, unknown>) || {};
  const revRaw = Array.isArray(root.revenue_30d) ? root.revenue_30d : [];
  const funnelRaw = Array.isArray(root.funnel) ? root.funnel : [];

  return {
    ok: true,
    data: {
      kpis: {
        monthlyRevenue: Number(kpis.monthly_revenue ?? 0),
        activeProCount: Number(kpis.active_pro_count ?? 0),
        totalUsers: Number(kpis.total_users ?? 0),
        newUsers7d: Number(kpis.new_users_7d ?? 0),
        ticketsDueSoon: Number(kpis.tickets_due_soon ?? 0),
        conversionRate: Number(kpis.conversion_rate ?? 0),
      },
      revenue30d: revRaw.map((item) => {
        const r = item as Record<string, unknown>;
        return {
          date: String(r.date ?? ''),
          label: String(r.label ?? ''),
          revenue: Number(r.revenue ?? 0),
          orders: Number(r.orders ?? 0),
        };
      }),
      funnel: funnelRaw.map((item) => {
        const f = item as Record<string, unknown>;
        return {
          key: String(f.key ?? ''),
          label: String(f.label ?? ''),
          count: Number(f.count ?? 0),
        };
      }),
      actionRequired: {
        reviewOrders: Number(actionReq.review_orders ?? 0),
        overdueTickets: Number(actionReq.overdue_tickets ?? 0),
        proExpiring7d: Number(actionReq.pro_expiring_7d ?? 0),
        webhookErrors7d: Number(actionReq.webhook_errors_7d ?? 0),
      },
      generatedAt: String(root.generated_at ?? new Date().toISOString()),
    },
  };
}

// ============================================================================
// 2. NGƯỜI DÙNG (/admin/users)
// ============================================================================

export async function listAdminUsersAction(params: {
  search?: string;
  plan?: string;
  filter?: string;
  page?: number;
  pageSize?: number;
}): Promise<ActionResult<PaginatedResult<AdminUserRow>>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_users', {
    p_search: params.search?.trim() || undefined,
    p_plan: params.plan || 'all',
    p_filter: params.filter || 'all',
    p_page: Math.max(1, params.page || 1),
    p_page_size: Math.min(100, Math.max(5, params.pageSize || 20)),
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  const root = data as Record<string, unknown>;
  const rawItems = Array.isArray(root.items) ? root.items : [];

  return {
    ok: true,
    data: {
      items: rawItems.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          userId: String(r.user_id ?? ''),
          username: String(r.username ?? ''),
          isAdmin: Boolean(r.is_admin),
          plan: r.plan === 'pro' ? 'pro' : 'free',
          proEndsAt: typeof r.pro_ends_at === 'string' ? r.pro_ends_at : null,
          invoicesUsed: Number(r.invoices_used ?? 0),
          bonusInvoices: Number(r.bonus_invoices ?? 0),
          invoiceLimit:
            r.invoice_limit === null || r.invoice_limit === undefined
              ? null
              : Number(r.invoice_limit),
          reconciliationsUsed: Number(r.reconciliations_used ?? 0),
          bonusReconciliations: Number(r.bonus_reconciliations ?? 0),
          reconcileLimit:
            r.reconcile_limit === null || r.reconcile_limit === undefined
              ? null
              : Number(r.reconcile_limit),
          freeGranted: Boolean(r.free_granted),
          lockedAt: typeof r.locked_at === 'string' ? r.locked_at : null,
          lockReason:
            typeof r.lock_reason === 'string' &&
            r.lock_reason.trim() !== '' &&
            r.lock_reason.trim() !== DEFAULT_EMPTY_REASON
              ? r.lock_reason
              : null,
          createdAt: String(r.created_at ?? ''),
          lastActiveAt: String(r.last_active_at ?? ''),
          storedInvoicesCount: Number(r.stored_invoices_count ?? 0),
          storedReconciliationsCount: Number(r.stored_reconciliations_count ?? 0),
          deviceCount: Number(r.device_count ?? 0),
          paidOrdersCount: Number(r.paid_orders_count ?? 0),
        };
      }),
      total: Number(root.total ?? 0),
      page: Number(root.page ?? 1),
      pageSize: Number(root.page_size ?? 20),
    },
  };
}

export async function adminGrantBonusAction(input: {
  userId: string;
  addInvoices: number;
  addReconciliations: number;
  reason: string;
}): Promise<ActionResult<{ bonusInvoices: number; bonusReconciliations: number }>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    userId: z.uuid(),
    addInvoices: z.number().int().min(-10000).max(100000),
    addReconciliations: z.number().int().min(-1000).max(10000),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Thông số tặng lượt hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_grant_bonus', {
    p_user_id: parsed.data.userId,
    p_add_invoices: parsed.data.addInvoices,
    p_add_reconciliations: parsed.data.addReconciliations,
    p_reason: parsed.data.reason,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  const obj = data as Record<string, unknown>;
  revalidatePath('/admin/users');
  return {
    ok: true,
    data: {
      bonusInvoices: Number(obj.bonus_invoices ?? 0),
      bonusReconciliations: Number(obj.bonus_reconciliations ?? 0),
    },
  };
}

export async function adminGrantProAction(input: {
  userId: string;
  days: number;
  reason: string;
}): Promise<ActionResult<{ proEndsAt: string }>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    userId: z.uuid(),
    days: z.number().int().min(1).max(3650),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Số ngày cấp Pro hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_grant_pro', {
    p_user_id: parsed.data.userId,
    p_days: parsed.data.days,
    p_reason: parsed.data.reason,
  });

  if (error || !data) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/users');
  return { ok: true, data: { proEndsAt: String(data) } };
}

export async function adminSetFreeSlotAction(input: {
  userId: string;
  granted: boolean;
  reason: string;
}): Promise<ActionResult<{ freeGranted: boolean }>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    userId: z.uuid(),
    granted: z.boolean(),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Tham số mở suất hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_set_free_slot', {
    p_user_id: parsed.data.userId,
    p_granted: parsed.data.granted,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  revalidatePath('/admin/users');
  return { ok: true, data: { freeGranted: Boolean(data) } };
}

export async function adminToggleUserLockAction(input: {
  userId: string;
  locked: boolean;
  reason: string;
}): Promise<ActionResult<{ locked: boolean }>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    userId: z.uuid(),
    locked: z.boolean(),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Tham số khoá/mở khoá hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_toggle_user_lock', {
    p_user_id: parsed.data.userId,
    p_locked: parsed.data.locked,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  revalidatePath('/admin/users');
  return { ok: true, data: { locked: Boolean(data) } };
}

// ============================================================================
// 3. ĐƠN HÀNG (/admin/orders)
// ============================================================================

export async function listAdminOrdersAction(params: {
  search?: string;
  status?: string;
  cycle?: string;
  page?: number;
  pageSize?: number;
}): Promise<ActionResult<PaginatedResult<AdminOrderRow>>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_orders', {
    p_search: params.search?.trim() || undefined,
    p_status: params.status || 'all',
    p_cycle: params.cycle || 'all',
    p_page: Math.max(1, params.page || 1),
    p_page_size: Math.min(100, Math.max(5, params.pageSize || 20)),
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  const root = data as Record<string, unknown>;
  const rawItems = Array.isArray(root.items) ? root.items : [];

  return {
    ok: true,
    data: {
      items: rawItems.map((row) => {
        const r = row as Record<string, unknown>;
        const eventsRaw = Array.isArray(r.events) ? r.events : [];
        return {
          orderCode: Number(r.order_code ?? 0),
          userId: typeof r.user_id === 'string' ? r.user_id : null,
          username: typeof r.username === 'string' ? r.username : null,
          cycle: r.cycle === 'year' ? 'year' : 'month',
          listAmount: Number(r.list_amount ?? 0),
          discountAmount: Number(r.discount_amount ?? 0),
          amount: Number(r.amount ?? 0),
          refundedAmount: Number(r.refunded_amount ?? 0),
          refundedAt: typeof r.refunded_at === 'string' ? r.refunded_at : null,
          status: (r.status as AdminOrderRow['status']) || 'pending',
          promotionId: typeof r.promotion_id === 'string' ? r.promotion_id : null,
          promoCode: typeof r.promo_code === 'string' ? r.promo_code : null,
          promoName: typeof r.promo_name === 'string' ? r.promo_name : null,
          adminNote:
            typeof r.admin_note === 'string' &&
            r.admin_note.trim() !== '' &&
            r.admin_note.trim() !== DEFAULT_EMPTY_REASON
              ? r.admin_note
              : null,
          expiresAt: String(r.expires_at ?? ''),
          paidAt: typeof r.paid_at === 'string' ? r.paid_at : null,
          createdAt: String(r.created_at ?? ''),
          events: eventsRaw.map((ev) => {
            const e = ev as Record<string, unknown>;
            return {
              reference: String(e.reference ?? ''),
              amount: Number(e.amount ?? 0),
              receivedAt: String(e.received_at ?? ''),
            };
          }),
        };
      }),
      total: Number(root.total ?? 0),
      page: Number(root.page ?? 1),
      pageSize: Number(root.page_size ?? 20),
    },
  };
}

export async function adminResolveOrderAction(input: {
  orderCode: number;
  action: 'activate' | 'cancel' | 'mark_refund';
  refundAmount?: number | null;
  reason: string;
}): Promise<ActionResult<Record<string, unknown>>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    orderCode: z.number().int().positive(),
    action: z.enum(['activate', 'cancel', 'mark_refund']),
    refundAmount: z.number().int().min(0).nullable().optional(),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Thông tin xử lý đơn hàng hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_resolve_order', {
    p_order_code: parsed.data.orderCode,
    p_action: parsed.data.action,
    p_refund_amount: parsed.data.refundAmount ?? null,
    p_reason: parsed.data.reason,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/orders');
  revalidatePath('/admin/users');
  return { ok: true, data: data as Record<string, unknown> };
}

// ============================================================================
// 4. TICKET PHÂN TRANG (/admin/tickets)
// ============================================================================

export async function listAdminTicketsPaginatedAction(params: {
  search?: string;
  category?: string;
  status?: string;
  sla?: string;
  page?: number;
  pageSize?: number;
}): Promise<ActionResult<PaginatedResult<TicketDetailItem>>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_tickets_paginated', {
    p_search: params.search?.trim() || undefined,
    p_category: params.category || 'all',
    p_status: params.status || 'all',
    p_sla: params.sla || 'all',
    p_page: Math.max(1, params.page || 1),
    p_page_size: Math.min(100, Math.max(5, params.pageSize || 20)),
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  const root = data as Record<string, unknown>;
  const rawItems = Array.isArray(root.items) ? root.items : [];

  return {
    ok: true,
    data: {
      items: rawItems.map((row) => {
        const r = row as Record<string, unknown>;
        const rawMsgs = Array.isArray(r.messages) ? r.messages : [];
        const messages: TicketMessageItem[] = rawMsgs.map((m) => {
          const mm = m as Record<string, unknown>;
          return {
            id: String(mm.id ?? ''),
            fromAdmin: Boolean(mm.from_admin),
            internal: Boolean(mm.internal),
            body: String(mm.body ?? ''),
            createdAt: String(mm.created_at ?? ''),
          };
        });
        return {
          id: String(r.id ?? ''),
          userId: typeof r.user_id === 'string' ? r.user_id : null,
          username: typeof r.username === 'string' ? r.username : null,
          category: (r.category as TicketCategory) || 'support',
          privacyAction: (r.privacy_action as PrivacyAction | null) ?? null,
          subject: String(r.subject ?? ''),
          status: (r.status as TicketStatus) || 'new',
          acknowledgedAt:
            typeof r.acknowledged_at === 'string' ? r.acknowledged_at : null,
          dueAt: typeof r.due_at === 'string' ? r.due_at : null,
          createdAt: String(r.created_at ?? ''),
          hasNewAdminReply: false,
          messages,
        };
      }),
      total: Number(root.total ?? 0),
      page: Number(root.page ?? 1),
      pageSize: Number(root.page_size ?? 20),
    },
  };
}

// ============================================================================
// 5. GÓI & GIÁ (/admin/plans)
// ============================================================================

export async function getAdminPlansAndPricesAction(): Promise<
  ActionResult<{ plans: AdminPlanRow[]; prices: AdminPriceRow[] }>
> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_get_plans_and_prices');

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  const root = data as Record<string, unknown>;
  const rawPlans = Array.isArray(root.plans) ? root.plans : [];
  const rawPrices = Array.isArray(root.prices) ? root.prices : [];

  return {
    ok: true,
    data: {
      plans: rawPlans.map((p) => {
        const row = p as Record<string, unknown>;
        const code = row.code === 'pro' ? 'pro' : 'free';
        return {
          code,
          name: String(row.name ?? ''),
          invoiceLimit:
            row.invoice_limit === null || row.invoice_limit === undefined
              ? null
              : Number(row.invoice_limit),
          reconcileLimit:
            row.reconcile_limit === null || row.reconcile_limit === undefined
              ? null
              : Number(row.reconcile_limit),
          historyMonths:
            row.history_months === null || row.history_months === undefined
              ? null
              : Number(row.history_months),
          features: parsePlanFeatures(
            row.features,
            code === 'pro' ? DEFAULT_PRO_FEATURES : DEFAULT_FREE_FEATURES
          ),
          updatedAt: String(row.updated_at ?? ''),
        };
      }),
      prices: rawPrices.map((pr) => {
        const row = pr as Record<string, unknown>;
        return {
          id: String(row.id ?? ''),
          planCode: String(row.plan_code ?? 'pro'),
          cycle: row.cycle === 'year' ? 'year' : 'month',
          amount: Number(row.amount ?? 0),
          activeFrom: String(row.active_from ?? ''),
          createdAt: String(row.created_at ?? ''),
          state:
            row.state === 'active' || row.state === 'scheduled'
              ? row.state
              : 'past',
        };
      }),
    },
  };
}

export async function previewPlanLimitImpactAction(input: {
  planCode: 'free' | 'pro';
  invoiceLimit: number | null;
  reconcileLimit: number | null;
}): Promise<ActionResult<LimitImpactPreview>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_preview_limit_impact', {
    p_plan_code: input.planCode,
    p_invoice_limit: input.invoiceLimit,
    p_reconcile_limit: input.reconcileLimit,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  const obj = data as Record<string, unknown>;
  return {
    ok: true,
    data: {
      affectedInvoices: Number(obj.affected_invoices ?? 0),
      affectedReconciles: Number(obj.affected_reconciles ?? 0),
      affectedTotal: Number(obj.affected_total ?? 0),
    },
  };
}

export async function adminUpdatePlanAction(input: {
  code: 'free' | 'pro';
  name: string;
  invoiceLimit: number | null;
  reconcileLimit: number | null;
  historyMonths: number | null;
  features: PlanFeatures;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    code: z.enum(['free', 'pro']),
    name: z.string().trim().min(2).max(80),
    invoiceLimit: z.number().int().min(0).max(1_000_000).nullable(),
    reconcileLimit: z.number().int().min(0).max(100_000).nullable(),
    historyMonths: z.number().int().min(0).max(1200).nullable(),
    features: z.object({
      view_table: z.boolean(),
      raw_sheet: z.boolean(),
      custom_export: z.boolean(),
      search_sheets: z.boolean(),
      edit_invoice_identity: z.boolean(),
    }),
    reason: reasonSchema,
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Thông số gói dịch vụ hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_update_plan', {
    p_code: parsed.data.code,
    p_name: parsed.data.name,
    p_invoice_limit: parsed.data.invoiceLimit,
    p_reconcile_limit: parsed.data.reconcileLimit,
    p_history_months: parsed.data.historyMonths,
    p_features: parsed.data.features,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  revalidatePublicConfig([CONFIG_CACHE_TAGS.PLANS]);
  revalidatePath('/admin/plans');
  revalidatePath('/');
  revalidatePath('/pricing');
  return { ok: true, data: undefined };
}

export async function adminSchedulePriceAction(input: {
  planCode: 'pro';
  cycle: 'month' | 'year';
  amount: number;
  activeFromIso: string;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    planCode: z.literal('pro'),
    cycle: z.enum(['month', 'year']),
    amount: z.number().int().min(0).max(100_000_000),
    activeFromIso: z.string().min(10),
    reason: reasonSchema,
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success || Number.isNaN(new Date(parsed.data.activeFromIso).getTime())) {
    return { ok: false, error: 'Mức giá, thời điểm áp dụng hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_schedule_price', {
    p_plan_code: parsed.data.planCode,
    p_cycle: parsed.data.cycle,
    p_amount: parsed.data.amount,
    p_active_from: parsed.data.activeFromIso,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  revalidatePublicConfig([CONFIG_CACHE_TAGS.PRICES]);
  revalidatePath('/admin/plans');
  revalidatePath('/');
  revalidatePath('/pricing');
  return { ok: true, data: undefined };
}

export async function adminCancelScheduledPriceAction(input: {
  priceId: string;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    priceId: z.uuid(),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Mã mức giá hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_cancel_scheduled_price', {
    p_price_id: parsed.data.priceId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapAdminRpcError(error) };
  }

  revalidatePublicConfig([CONFIG_CACHE_TAGS.PRICES]);
  revalidatePath('/admin/plans');
  return { ok: true, data: undefined };
}
