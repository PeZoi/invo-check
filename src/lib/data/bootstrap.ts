'use server';

import { DEFAULT_SETTINGS } from '@/types/invoice';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import { maskEmail } from '@/lib/auth/constants';
import { getPublicRuntimeConfig } from '@/lib/config/public-config';
import {
  DEFAULT_PRO_FEATURES,
  parsePlanFeatures,
  type PublicRuntimeConfig,
} from '@/lib/config/types';
import {
  mapInvoiceRowToInvoice,
  mapPaymentOrderRowToSummary,
  mapProfileRowToSettings,
  mapReconciliationRowToSnapshot,
} from './mappers';
import {
  buildGuestPlanSnapshot,
  type AppBootstrapData,
  type DataActionResult,
  type PlanSnapshot,
} from './types';

function computePlanSnapshot(
  usage: {
    invoices_used: number;
    reconciliations_used: number;
    bonus_invoices?: number | null;
    bonus_reconciliations?: number | null;
    free_granted: boolean;
  } | null,
  activeSubs: Array<{
    starts_at: string;
    ends_at: string;
    features_snapshot?: unknown;
  }>,
  config: PublicRuntimeConfig
): PlanSnapshot {
  const now = Date.now();
  const parsedSubs = activeSubs
    .map((s) => ({
      startsAtMs: new Date(s.starts_at).getTime(),
      endsAtMs: new Date(s.ends_at).getTime(),
      endsAt: s.ends_at,
      featuresSnapshot: s.features_snapshot,
    }))
    .filter((s) => Number.isFinite(s.startsAtMs) && Number.isFinite(s.endsAtMs));

  const activeNowSubs = parsedSubs.filter(
    (s) => now >= s.startsAtMs && now < s.endsAtMs
  );
  const hasActiveNow = activeNowSubs.length > 0;

  const furthestEnd = hasActiveNow
    ? parsedSubs
        .filter((s) => s.endsAtMs > now)
        .sort((a, b) => b.endsAtMs - a.endsAtMs)[0]?.endsAt ?? null
    : null;

  const isPro = Boolean(furthestEnd);
  const planDef = isPro ? config.plans.pro : config.plans.free;
  const bonusInvoices = Math.max(0, Number(usage?.bonus_invoices ?? 0));
  const bonusReconciliations = Math.max(0, Number(usage?.bonus_reconciliations ?? 0));

  // Người đang Pro giữ quyền lợi đã mua đến hết kỳ (features_snapshot trên subscription)
  const latestActiveSnapshot = activeNowSubs.sort((a, b) => b.endsAtMs - a.endsAtMs)[0]
    ?.featuresSnapshot;
  const features = isPro
    ? latestActiveSnapshot
      ? parsePlanFeatures(latestActiveSnapshot, DEFAULT_PRO_FEATURES)
      : { ...planDef.features }
    : { ...planDef.features };

  const invoicesLimit =
    planDef.invoiceLimit === null ? null : planDef.invoiceLimit + bonusInvoices;
  const reconciliationsLimit =
    planDef.reconcileLimit === null
      ? null
      : planDef.reconcileLimit + bonusReconciliations;

  return {
    isPro,
    proEndsAt: furthestEnd,
    invoicesUsed: usage?.invoices_used ?? 0,
    invoicesLimit,
    bonusInvoices,
    reconciliationsUsed: usage?.reconciliations_used ?? 0,
    reconciliationsLimit,
    bonusReconciliations,
    historyMonths: planDef.historyMonths,
    features,
    freeGranted: usage?.free_granted ?? false,
  };
}

/**
 * Tải toàn bộ dữ liệu khởi tạo cho ứng dụng trên máy chủ.
 */
export async function loadAppBootstrapData(): Promise<AppBootstrapData> {
  const runtimeConfig = await getPublicRuntimeConfig();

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
      plan: buildGuestPlanSnapshot(runtimeConfig),
      runtimeConfig,
      invoices: [],
      settings: DEFAULT_SETTINGS,
      reconciliationHistory: [],
      paymentOrders: [],
    };
  }

  const supabase = await createSupabaseServerClient();

  const [profileRes, usageRes, subsRes, invoicesRes, recRes, ordersRes, adminRes] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', claims.userId).maybeSingle(),
      supabase
        .from('usage_counters')
        .select(
          'invoices_used, reconciliations_used, bonus_invoices, bonus_reconciliations, free_granted'
        )
        .eq('user_id', claims.userId)
        .maybeSingle(),
      supabase
        .from('subscriptions')
        .select('starts_at, ends_at, features_snapshot')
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
      supabase.rpc('is_my_admin'),
    ]);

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
  const plan = computePlanSnapshot(usageRes.data ?? null, subsRes.data ?? [], runtimeConfig);
  const fallbackUsername = claims.email?.split('@')[0] || 'tai-khoan';
  const isAdmin = adminRes.error ? false : Boolean(adminRes.data);
  const currentTermsVersion = runtimeConfig.settings.currentTermsVersion;

  return {
    authenticated: true,
    account: {
      userId: claims.userId,
      username: profile?.username || fallbackUsername,
      isAdmin,
      lockedAt: profile?.locked_at ?? null,
      lockReason: profile?.lock_reason ?? null,
      lastBackupAt: profile?.last_backup_at ?? null,
      termsVersion: profile?.terms_version ?? null,
      consentedAt: profile?.consented_at ?? null,
      needsTermsReconsent: Boolean(
        profile && profile.terms_version !== currentTermsVersion
      ),
      recoveryEmail,
    },
    plan,
    runtimeConfig,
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
  const [supabase, runtimeConfig] = await Promise.all([
    createSupabaseServerClient(),
    getPublicRuntimeConfig(),
  ]);
  const [usageRes, subsRes] = await Promise.all([
    supabase
      .from('usage_counters')
      .select(
        'invoices_used, reconciliations_used, bonus_invoices, bonus_reconciliations, free_granted'
      )
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('subscriptions')
      .select('starts_at, ends_at, features_snapshot')
      .eq('user_id', userId)
      .order('ends_at', { ascending: false })
      .limit(50),
  ]);
  return computePlanSnapshot(usageRes.data ?? null, subsRes.data ?? [], runtimeConfig);
}
