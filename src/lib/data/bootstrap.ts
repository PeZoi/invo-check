'use server';

import { DEFAULT_SETTINGS } from '@/types/invoice';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import { CURRENT_TERMS_VERSION, maskEmail } from '@/lib/auth/constants';
import {
  mapInvoiceRowToInvoice,
  mapPaymentOrderRowToSummary,
  mapProfileRowToSettings,
  mapReconciliationRowToSnapshot,
} from './mappers';
import {
  EMPTY_PLAN_SNAPSHOT,
  FREE_INVOICE_LIMIT,
  FREE_RECONCILIATION_LIMIT,
  type AppBootstrapData,
  type DataActionResult,
  type PlanSnapshot,
} from './types';

function computePlanSnapshot(
  usage: {
    invoices_used: number;
    reconciliations_used: number;
    free_granted: boolean;
  } | null,
  activeSubs: Array<{ starts_at: string; ends_at: string }>
): PlanSnapshot {
  const now = Date.now();
  const parsedSubs = activeSubs
    .map((s) => ({
      startsAtMs: new Date(s.starts_at).getTime(),
      endsAtMs: new Date(s.ends_at).getTime(),
      endsAt: s.ends_at,
    }))
    .filter((s) => Number.isFinite(s.startsAtMs) && Number.isFinite(s.endsAtMs));

  // Đang ở gói Pro nếu có ít nhất 1 kỳ đang hiệu lực tại thời điểm hiện tại
  const hasActiveNow = parsedSubs.some((s) => now >= s.startsAtMs && now < s.endsAtMs);

  // Khi đang Pro, ngày hết hạn tổng là ends_at xa nhất của chuỗi các kỳ gia hạn nối tiếp
  const furthestEnd = hasActiveNow
    ? parsedSubs
        .filter((s) => s.endsAtMs > now)
        .sort((a, b) => b.endsAtMs - a.endsAtMs)[0]?.endsAt ?? null
    : null;

  return {
    isPro: Boolean(furthestEnd),
    proEndsAt: furthestEnd,
    invoicesUsed: usage?.invoices_used ?? 0,
    invoicesLimit: FREE_INVOICE_LIMIT,
    reconciliationsUsed: usage?.reconciliations_used ?? 0,
    reconciliationsLimit: FREE_RECONCILIATION_LIMIT,
    freeGranted: usage?.free_granted ?? false,
  };
}

/**
 * Tải toàn bộ dữ liệu khởi tạo cho ứng dụng trên máy chủ.
 * - Khách chưa đăng nhập: KHÔNG truy vấn database (đúng mục 13).
 * - Người đã đăng nhập: đọc theo RLS (và chỉ đọc email khôi phục dạng che qua admin).
 */
export async function loadAppBootstrapData(): Promise<AppBootstrapData> {
  let claims = null;
  try {
    claims = await getServerAuthClaims();
  } catch {
    claims = null;
  }

  if (!claims?.userId) {
    return {
      authenticated: false,
      account: null,
      plan: EMPTY_PLAN_SNAPSHOT,
      invoices: [],
      settings: DEFAULT_SETTINGS,
      reconciliationHistory: [],
      paymentOrders: [],
    };
  }

  const supabase = await createSupabaseServerClient();

  const [profileRes, usageRes, subsRes, invoicesRes, recRes, ordersRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .eq('id', claims.userId)
      .maybeSingle(),
    supabase
      .from('usage_counters')
      .select('invoices_used, reconciliations_used, free_granted')
      .eq('user_id', claims.userId)
      .maybeSingle(),
    supabase
      .from('subscriptions')
      .select('starts_at, ends_at')
      .eq('user_id', claims.userId)
      .order('ends_at', { ascending: false })
      .limit(50),
    supabase
      .from('invoices')
      .select('*')
      .eq('user_id', claims.userId)
      .order('added_at', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('reconciliations')
      .select('*')
      .eq('user_id', claims.userId)
      .order('updated_at', { ascending: false })
      .limit(60),
    supabase
      .from('payment_orders')
      .select('*')
      .eq('user_id', claims.userId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  // Đọc trạng thái email khôi phục (chỉ trả bản che ng***@gmail.com) qua RPC auth.uid()
  let recoveryEmail: { masked: string; verified: boolean } | null = null;
  try {
    const { data: recRows } = await supabase.rpc('get_my_recovery_email');
    const recEmailRow = Array.isArray(recRows) ? recRows[0] : null;
    if (recEmailRow?.email) {
      recoveryEmail = {
        masked: maskEmail(recEmailRow.email),
        verified: Boolean(recEmailRow.verified_at),
      };
    }
  } catch {
    recoveryEmail = null;
  }

  const profile = profileRes.data ?? null;
  const plan = computePlanSnapshot(usageRes.data ?? null, subsRes.data ?? []);
  const fallbackUsername = claims.email?.split('@')[0] || 'tai-khoan';

  return {
    authenticated: true,
    account: {
      userId: claims.userId,
      username: profile?.username || fallbackUsername,
      isAdmin: Boolean(profile?.is_admin),
      lastBackupAt: profile?.last_backup_at ?? null,
      termsVersion: profile?.terms_version ?? null,
      consentedAt: profile?.consented_at ?? null,
      needsTermsReconsent: Boolean(
        profile && profile.terms_version !== CURRENT_TERMS_VERSION
      ),
      recoveryEmail,
    },
    plan,
    invoices: (invoicesRes.data ?? []).map(mapInvoiceRowToInvoice),
    settings: mapProfileRowToSettings(profile),
    reconciliationHistory: (recRes.data ?? []).map(mapReconciliationRowToSnapshot),
    paymentOrders: (ordersRes.data ?? []).map(mapPaymentOrderRowToSummary),
  };
}

/**
 * Server Action làm mới dữ liệu khi client bấm "Thử lại" hoặc sau khi thanh toán/đổi cài đặt.
 */
export async function refreshAppDataAction(): Promise<DataActionResult<AppBootstrapData>> {
  try {
    const claims = await getServerAuthClaims();
    if (!claims?.userId) {
      return {
        ok: false,
        code: 'UNAUTHENTICATED',
        error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      };
    }
    const data = await loadAppBootstrapData();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      code: 'NETWORK',
      error: 'Không thể tải dữ liệu từ máy chủ. Vui lòng thử lại.',
    };
  }
}

/**
 * Helper đọc nhanh PlanSnapshot mới nhất sau các thao tác thêm/đối chiếu.
 */
export async function fetchLatestPlanSnapshot(userId: string): Promise<PlanSnapshot> {
  const supabase = await createSupabaseServerClient();
  const [usageRes, subsRes] = await Promise.all([
    supabase
      .from('usage_counters')
      .select('invoices_used, reconciliations_used, free_granted')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('subscriptions')
      .select('starts_at, ends_at')
      .eq('user_id', userId)
      .order('ends_at', { ascending: false })
      .limit(50),
  ]);
  return computePlanSnapshot(usageRes.data ?? null, subsRes.data ?? []);
}
