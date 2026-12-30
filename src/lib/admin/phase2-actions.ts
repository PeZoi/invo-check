'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { Json } from '@/types/database';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireAdminAction } from './guard';
import { revalidatePublicConfig } from '@/lib/config/public-config';
import {
  CONFIG_CACHE_TAGS,
  type BillingCycle,
  type PlanChangeNoticeConfig,
  type TopAnnouncementConfig,
} from '@/lib/config/types';
import type {
  AdminAuditLogRow,
  AdminCmsDocumentRow,
  AdminMemberRow,
  AdminPromotionRow,
  AdminPromotionUsageResult,
  AdminPromotionUsageRow,
  AdminSecurityOverview,
  AdminSettingEntry,
  CmsSlug,
  PaginatedResult,
  SecurityClaimRow,
  SecurityDeviceRow,
  SecurityEventRow,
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

function mapPhase2Error(err: { message?: string } | null | undefined): string {
  const msg = (err?.message || '').toUpperCase();
  if (msg.includes('FORBIDDEN') || msg.includes('UNAUTHENTICATED')) {
    return 'Không có quyền quản trị.';
  }
  if (msg.includes('REASON_REQUIRED')) {
    return 'Vui lòng nhập lý do thay đổi.';
  }
  if (msg.includes('DISCOUNT_EXCEEDS_CAP')) {
    return 'Mức giảm phần trăm vượt quá giới hạn tối đa đang cấu hình trong Cài đặt (mặc định 50%).';
  }
  if (msg.includes('PROMOTIONS_CODE') || msg.includes('DUPLICATE KEY')) {
    return 'Mã khuyến mại này đã tồn tại. Vui lòng chọn mã khác.';
  }
  if (msg.includes('INVALID_PROMO_WINDOW')) {
    return 'Thời gian kết thúc phải lớn hơn thời gian bắt đầu.';
  }
  if (msg.includes('USER_NOT_FOUND')) {
    return 'Không tìm thấy tài khoản với username này.';
  }
  if (msg.includes('ALREADY_ADMIN')) {
    return 'Tài khoản này đã là quản trị viên.';
  }
  if (msg.includes('CANNOT_REMOVE_SELF_ADMIN')) {
    return 'Không thể tự gỡ quyền quản trị của chính mình.';
  }
  if (msg.includes('CANNOT_REMOVE_LAST_ADMIN')) {
    return 'Không thể gỡ quản trị viên cuối cùng của hệ thống.';
  }
  if (msg.includes('SECRETS_NOT_ALLOWED')) {
    return 'Không được lưu mật khẩu hoặc khoá bí mật trong app_settings.';
  }
  return 'Thao tác không thành công trên máy chủ. Vui lòng thử lại.';
}

// ============================================================================
// 1. KHUYẾN MẠI (/admin/promotions)
// ============================================================================

export async function listAdminPromotionsAction(params: {
  search?: string;
  state?: string;
  page?: number;
  pageSize?: number;
}): Promise<
  ActionResult<PaginatedResult<AdminPromotionRow> & { maxDiscountPercent: number }>
> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_promotions', {
    p_search: params.search?.trim() || undefined,
    p_state: params.state || 'all',
    p_page: Math.max(1, params.page || 1),
    p_page_size: Math.min(100, Math.max(5, params.pageSize || 20)),
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  const root = data as Record<string, unknown>;
  const rawItems = Array.isArray(root.items) ? root.items : [];

  return {
    ok: true,
    data: {
      items: rawItems.map((row) => {
        const r = row as Record<string, unknown>;
        const rawCycles = Array.isArray(r.cycles) ? r.cycles : [];
        return {
          id: String(r.id ?? ''),
          code: typeof r.code === 'string' ? r.code : null,
          name: String(r.name ?? ''),
          kind: r.kind === 'amount' ? 'amount' : 'percent',
          value: Number(r.value ?? 0),
          cycles: rawCycles.filter(
            (c): c is BillingCycle => c === 'month' || c === 'year'
          ),
          startsAt: String(r.starts_at ?? ''),
          endsAt: String(r.ends_at ?? ''),
          maxUses:
            r.max_uses === null || r.max_uses === undefined
              ? null
              : Number(r.max_uses),
          perUser: Number(r.per_user ?? 1),
          used: Number(r.used ?? 0),
          enabled: Boolean(r.enabled),
          state: (r.state as AdminPromotionRow['state']) || 'disabled',
          createdAt: String(r.created_at ?? ''),
          updatedAt: String(r.updated_at ?? ''),
        };
      }),
      total: Number(root.total ?? 0),
      page: Number(root.page ?? 1),
      pageSize: Number(root.page_size ?? 20),
      maxDiscountPercent: Number(root.max_discount_percent ?? 50),
    },
  };
}

export async function adminUpsertPromotionAction(input: {
  id: string | null;
  code: string | null;
  name: string;
  kind: 'percent' | 'amount';
  value: number;
  cycles: BillingCycle[];
  startsAtIso: string;
  endsAtIso: string;
  maxUses: number | null;
  perUser: number;
  enabled: boolean;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    id: z.uuid().nullable(),
    code: z
      .string()
      .trim()
      .max(40)
      .regex(/^[A-Za-z0-9_-]*$/, 'Mã khuyến mại chỉ gồm chữ, số, gạch ngang và gạch dưới.')
      .nullable(),
    name: z.string().trim().min(2, 'Tên chương trình quá ngắn.').max(120),
    kind: z.enum(['percent', 'amount']),
    value: z.number().int().positive('Giá trị giảm phải lớn hơn 0.'),
    cycles: z.array(z.enum(['month', 'year'])).min(1, 'Chọn ít nhất 1 chu kỳ áp dụng.'),
    startsAtIso: z.string().min(10),
    endsAtIso: z.string().min(10),
    maxUses: z.number().int().positive().nullable(),
    perUser: z.number().int().min(1).max(100),
    enabled: z.boolean(),
    reason: reasonSchema,
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      error: Object.values(flat.fieldErrors).flat()[0] || 'Thông tin khuyến mại chưa hợp lệ.',
    };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_upsert_promotion', {
    p_id: d.id,
    p_code: d.code && d.code.trim() ? d.code.trim().toUpperCase() : null,
    p_name: d.name,
    p_kind: d.kind,
    p_value: d.value,
    p_cycles: d.cycles,
    p_starts_at: d.startsAtIso,
    p_ends_at: d.endsAtIso,
    p_max_uses: d.maxUses,
    p_per_user: d.perUser,
    p_enabled: d.enabled,
    p_reason: d.reason,
  });

  if (error) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePublicConfig([CONFIG_CACHE_TAGS.PROMOTIONS]);
  revalidatePath('/admin/promotions');
  revalidatePath('/');
  revalidatePath('/pricing');
  return { ok: true, data: undefined };
}

export async function adminTogglePromotionAction(input: {
  id: string;
  enabled: boolean;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    id: z.uuid(),
    enabled: z.boolean(),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Tham số hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_toggle_promotion', {
    p_id: parsed.data.id,
    p_enabled: parsed.data.enabled,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePublicConfig([CONFIG_CACHE_TAGS.PROMOTIONS]);
  revalidatePath('/admin/promotions');
  revalidatePath('/');
  revalidatePath('/pricing');
  return { ok: true, data: undefined };
}

export async function listAdminPromotionUsagesAction(input: {
  promotionId: string;
  status?: 'all' | 'paid' | 'holding' | 'released';
  page?: number;
  pageSize?: number;
}): Promise<ActionResult<AdminPromotionUsageResult>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    promotionId: z.uuid(),
    status: z.enum(['all', 'paid', 'holding', 'released']).optional().default('all'),
    page: z.number().int().min(1).optional().default(1),
    pageSize: z.number().int().min(5).max(100).optional().default(20),
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Tham số tra cứu lượt dùng khuyến mại chưa hợp lệ.' };
  }

  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_promotion_usages', {
    p_promotion_id: d.promotionId,
    p_status: d.status,
    p_page: d.page,
    p_page_size: d.pageSize,
  });

  if (error) {
    const code = (error as { code?: string }).code || '';
    const msg = (error.message || '').toLowerCase();
    if (code === 'PGRST202' || msg.includes('could not find the function')) {
      return {
        ok: false,
        error:
          'Chưa cài đặt hàm SQL admin_list_promotion_usages. Hãy chạy file supabase/migrations/202612300006_admin_promotion_usages_rpc.sql trong Supabase SQL Editor.',
      };
    }
    return { ok: false, error: mapPhase2Error(error) };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'Không đọc được danh sách lượt sử dụng khuyến mại.' };
  }

  const root = data as Record<string, unknown>;
  const rawSummary = (root.summary as Record<string, unknown>) || {};
  const rawItems = Array.isArray(root.items) ? root.items : [];

  const items: AdminPromotionUsageRow[] = rawItems.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      orderCode: Number(r.order_code ?? 0),
      userId: typeof r.user_id === 'string' ? r.user_id : null,
      username: typeof r.username === 'string' ? r.username : null,
      cycle: r.cycle === 'year' ? 'year' : 'month',
      listAmount: Number(r.list_amount ?? 0),
      discountAmount: Number(r.discount_amount ?? 0),
      amount: Number(r.amount ?? 0),
      status: (r.status as AdminPromotionUsageRow['status']) || 'pending',
      paidAt: typeof r.paid_at === 'string' ? r.paid_at : null,
      createdAt: String(r.created_at ?? ''),
    };
  });

  return {
    ok: true,
    data: {
      summary: {
        paidCount: Number(rawSummary.paid_count ?? 0),
        holdingCount: Number(rawSummary.holding_count ?? 0),
        releasedCount: Number(rawSummary.released_count ?? 0),
        uniqueUsers: Number(rawSummary.unique_users ?? 0),
        totalDiscountPaid: Number(rawSummary.total_discount_paid ?? 0),
        totalRevenuePaid: Number(rawSummary.total_revenue_paid ?? 0),
      },
      items,
      total: Number(root.total ?? 0),
      page: Number(root.page ?? d.page),
      pageSize: Number(root.page_size ?? d.pageSize),
    },
  };
}

// ============================================================================
// 2. NỘI DUNG CMS (/admin/content)
// ============================================================================

export async function getAdminCmsContentAction(): Promise<
  ActionResult<{
    documents: AdminCmsDocumentRow[];
    topAnnouncement: TopAnnouncementConfig;
    planChangeNotice: PlanChangeNoticeConfig;
  }>
> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_cms_documents');
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  const root = data as Record<string, unknown>;
  const rawDocs = Array.isArray(root.documents) ? root.documents : [];
  const ann = (root.top_announcement as Record<string, unknown>) || {};
  const notice = (root.plan_change_notice as Record<string, unknown>) || {};
  const rawTone = String(ann.tone ?? 'info');

  return {
    ok: true,
    data: {
      documents: rawDocs.map((d) => {
        const row = d as Record<string, unknown>;
        return {
          id: String(row.id ?? ''),
          slug: (row.slug as CmsSlug) || 'terms',
          version: String(row.version ?? ''),
          status:
            row.status === 'published' || row.status === 'archived'
              ? row.status
              : 'draft',
          title: String(row.title ?? ''),
          content:
            row.content && typeof row.content === 'object' && !Array.isArray(row.content)
              ? (row.content as AdminCmsDocumentRow['content'])
              : {},
          publishedAt:
            typeof row.published_at === 'string' ? row.published_at : null,
          updatedByUsername:
            typeof row.updated_by_username === 'string'
              ? row.updated_by_username
              : null,
          createdAt: String(row.created_at ?? ''),
          updatedAt: String(row.updated_at ?? ''),
        };
      }),
      topAnnouncement: {
        enabled: Boolean(ann.enabled),
        text: String(ann.text ?? ''),
        href: String(ann.href ?? ''),
        tone:
          rawTone === 'warning' || rawTone === 'success' ? rawTone : 'info',
      },
      planChangeNotice: {
        enabled: Boolean(notice.enabled),
        title: String(notice.title ?? ''),
        body: String(notice.body ?? ''),
        effectiveAt:
          typeof notice.effective_at === 'string' ? notice.effective_at : null,
      },
    },
  };
}

export async function adminSaveCmsDraftAction(input: {
  slug: CmsSlug;
  version: string;
  title: string;
  content: AdminCmsDocumentRow['content'];
  reason: string;
}): Promise<ActionResult<{ id: string }>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    slug: z.enum(['faq', 'terms', 'privacy', 'security']),
    version: z.string().trim().min(2).max(40),
    title: z.string().trim().min(2).max(160),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Thông tin bản nháp hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_save_cms_draft', {
    p_slug: parsed.data.slug,
    p_version: parsed.data.version,
    p_title: parsed.data.title,
    p_content: input.content as Json,
    p_reason: parsed.data.reason,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePath('/admin/content');
  return {
    ok: true,
    data: { id: String((data as Record<string, unknown>).id ?? '') },
  };
}

export async function adminPublishCmsDocumentAction(input: {
  docId: string;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    docId: z.uuid(),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Mã tài liệu hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_publish_cms_document', {
    p_doc_id: parsed.data.docId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePublicConfig([CONFIG_CACHE_TAGS.CONTENT, CONFIG_CACHE_TAGS.SETTINGS]);
  revalidatePath('/admin/content');
  revalidatePath('/');
  revalidatePath('/terms');
  revalidatePath('/privacy');
  revalidatePath('/security');
  return { ok: true, data: undefined };
}

// ============================================================================
// 3. BẢO MẬT (/admin/security)
// ============================================================================

export async function getAdminSecurityOverviewAction(params: {
  tab?: 'devices' | 'claims' | 'signin_failed' | 'emails' | 'claim_rejected';
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<ActionResult<AdminSecurityOverview>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const tab = params.tab || 'devices';
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_get_security_overview', {
    p_tab: tab,
    p_search: params.search?.trim() || undefined,
    p_page: Math.max(1, params.page || 1),
    p_page_size: Math.min(100, Math.max(5, params.pageSize || 20)),
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  const root = data as Record<string, unknown>;
  const stats = (root.stats as Record<string, unknown>) || {};
  const rawItems = Array.isArray(root.items) ? root.items : [];

  const devices: SecurityDeviceRow[] =
    tab === 'devices'
      ? rawItems.map((item) => {
          const r = item as Record<string, unknown>;
          const rawAccounts = Array.isArray(r.accounts) ? r.accounts : [];
          return {
            deviceId: String(r.device_id ?? ''),
            shortHash: String(r.short_hash ?? ''),
            createdAt: String(r.created_at ?? ''),
            totalAccounts: Number(r.total_accounts ?? 0),
            grantedAccounts: Number(r.granted_accounts ?? 0),
            blockedAccounts: Number(r.blocked_accounts ?? 0),
            accounts: rawAccounts.map((acc) => {
              const a = acc as Record<string, unknown>;
              return {
                userId: String(a.user_id ?? ''),
                username: String(a.username ?? ''),
                grantedFree: Boolean(a.granted_free),
                currentFreeGranted: Boolean(a.current_free_granted),
                createdAt: String(a.created_at ?? ''),
              };
            }),
          };
        })
      : [];

  const claims: SecurityClaimRow[] =
    tab === 'claims'
      ? rawItems.map((item) => {
          const r = item as Record<string, unknown>;
          return {
            claimHash: String(r.claim_hash ?? ''),
            userId: String(r.user_id ?? ''),
            username: String(r.username ?? ''),
            createdAt: String(r.created_at ?? ''),
          };
        })
      : [];

  const events: SecurityEventRow[] =
    tab !== 'devices' && tab !== 'claims'
      ? rawItems.map((item) => {
          const r = item as Record<string, unknown>;
          return {
            id: Number(r.id ?? 0),
            eventType: String(r.event_type ?? ''),
            actorRef: typeof r.actor_ref === 'string' ? r.actor_ref : null,
            meta:
              r.meta && typeof r.meta === 'object' && !Array.isArray(r.meta)
                ? (r.meta as Record<string, unknown>)
                : {},
            createdAt: String(r.created_at ?? ''),
          };
        })
      : [];

  return {
    ok: true,
    data: {
      stats: {
        devicesHit: Number(stats.devices_hit ?? 0),
        maxPerDevice: Number(stats.max_per_device ?? 3),
        claimsTotal: Number(stats.claims_total ?? 0),
        signinFailed7d: Number(stats.signin_failed_7d ?? 0),
        emails7d: Number(stats.emails_7d ?? 0),
      },
      tab,
      devices,
      claims,
      events,
      total: Number(root.total ?? 0),
      page: Number(root.page ?? 1),
      pageSize: Number(root.page_size ?? 20),
    },
  };
}

export async function adminRemoveInvoiceClaimAction(input: {
  claimHash: string;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    claimHash: z.string().trim().min(16).max(128),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Mã dấu hoá đơn hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_remove_invoice_claim', {
    p_claim_hash: parsed.data.claimHash,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePath('/admin/security');
  return { ok: true, data: undefined };
}

// ============================================================================
// 4. CÀI ĐẶT HỆ THỐNG & QUẢN TRỊ VIÊN (/admin/settings)
// ============================================================================

export async function getAdminSettingsAndAdminsAction(): Promise<
  ActionResult<{
    settings: AdminSettingEntry[];
    admins: AdminMemberRow[];
    currentAdminId: string;
  }>
> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_get_settings_and_admins');
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  const root = data as Record<string, unknown>;
  const rawSettings = Array.isArray(root.settings) ? root.settings : [];
  const rawAdmins = Array.isArray(root.admins) ? root.admins : [];

  return {
    ok: true,
    data: {
      settings: rawSettings.map((s) => {
        const row = s as Record<string, unknown>;
        return {
          key: String(row.key ?? ''),
          value: row.value,
          isPublic: Boolean(row.is_public),
          updatedAt: String(row.updated_at ?? ''),
        };
      }),
      admins: rawAdmins.map((a) => {
        const row = a as Record<string, unknown>;
        return {
          userId: String(row.user_id ?? ''),
          username: String(row.username ?? ''),
          createdAt: String(row.created_at ?? ''),
        };
      }),
      currentAdminId: String(root.current_admin_id ?? ''),
    },
  };
}

export async function adminUpdateSettingsAction(input: {
  entries: Record<string, unknown>;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const parsedReason = reasonSchema.safeParse(input.reason);
  if (!parsedReason.success) {
    return { ok: false, error: 'Lý do thay đổi cần tối thiểu 3 ký tự.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_update_settings', {
    p_entries: input.entries as Json,
    p_reason: parsedReason.data,
  });

  if (error) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePublicConfig([CONFIG_CACHE_TAGS.SETTINGS, CONFIG_CACHE_TAGS.CONTENT]);
  revalidatePath('/admin/settings');
  revalidatePath('/admin/content');
  revalidatePath('/');
  revalidatePath('/pricing');
  revalidatePath('/terms');
  revalidatePath('/privacy');
  return { ok: true, data: undefined };
}

export async function adminAddAdminAction(input: {
  username: string;
  reason: string;
}): Promise<ActionResult<{ username: string }>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    username: z.string().trim().min(3).max(32),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Username hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_add_admin', {
    p_username: parsed.data.username.toLowerCase(),
    p_reason: parsed.data.reason,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePath('/admin/settings');
  return {
    ok: true,
    data: { username: String((data as Record<string, unknown>).username ?? '') },
  };
}

export async function adminRemoveAdminAction(input: {
  userId: string;
  reason: string;
}): Promise<ActionResult<void>> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const schema = z.object({
    userId: z.uuid(),
    reason: reasonSchema,
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Mã tài khoản hoặc lý do chưa hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('admin_remove_admin', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  revalidatePath('/admin/settings');
  return { ok: true, data: undefined };
}

// ============================================================================
// 5. NHẬT KÝ THAY ĐỔI (/admin/audit)
// ============================================================================

export async function listAdminAuditLogsAction(params: {
  search?: string;
  action?: string;
  adminUsername?: string;
  page?: number;
  pageSize?: number;
}): Promise<
  ActionResult<
    PaginatedResult<AdminAuditLogRow> & {
      availableActions: string[];
      availableAdmins: string[];
    }
  >
> {
  const auth = await requireAdminAction();
  if (!auth.ok) return auth;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_audit_logs_v2', {
    p_search: params.search?.trim() || undefined,
    p_action: params.action || 'all',
    p_admin_username: params.adminUsername || 'all',
    p_page: Math.max(1, params.page || 1),
    p_page_size: Math.min(100, Math.max(5, params.pageSize || 25)),
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapPhase2Error(error) };
  }

  const root = data as Record<string, unknown>;
  const rawItems = Array.isArray(root.items) ? root.items : [];
  const availableActions = Array.isArray(root.available_actions)
    ? root.available_actions.map(String)
    : [];
  const availableAdmins = Array.isArray(root.available_admins)
    ? root.available_admins.map(String)
    : [];

  return {
    ok: true,
    data: {
      items: rawItems.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          id: Number(r.id ?? 0),
          adminId: String(r.admin_id ?? ''),
          adminUsername: String(r.admin_username ?? 'admin'),
          action: String(r.action ?? ''),
          target: typeof r.target === 'string' ? r.target : null,
          before: r.before ?? null,
          after: r.after ?? null,
          reason: typeof r.reason === 'string' ? r.reason : null,
          createdAt: String(r.created_at ?? ''),
        };
      }),
      total: Number(root.total ?? 0),
      page: Number(root.page ?? 1),
      pageSize: Number(root.page_size ?? 25),
      availableActions,
      availableAdmins,
    },
  };
}
