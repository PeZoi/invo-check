import { unstable_cache, revalidateTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import {
  CONFIG_CACHE_TAGS,
  DEFAULT_FREE_FEATURES,
  DEFAULT_PRO_FEATURES,
  parsePlanFeatures,
  type AutoPromotionSummary,
  type ConfigCacheTag,
  type PublicRuntimeConfig,
  type RuntimeRateConfig,
} from './types';

function createStatelessPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function asObject(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

function asNullableInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? Math.trunc(num) : null;
}

function asPositiveInt(val: unknown, fallback: number): number {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? Math.trunc(num) : fallback;
}

function parseAutoPromotion(raw: unknown): AutoPromotionSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string') return null;

  return {
    id: obj.id,
    name: String(obj.name ?? ''),
    kind: obj.kind === 'amount' ? 'amount' : 'percent',
    value: Number(obj.value ?? 0),
    startsAt: String(obj.starts_at ?? ''),
    endsAt: String(obj.ends_at ?? ''),
    maxUses: asNullableInt(obj.max_uses),
    used: Number(obj.used ?? 0),
    remainingUses: asNullableInt(obj.remaining_uses),
    discountAmount: Number(obj.discount_amount ?? 0),
    finalAmount: Number(obj.final_amount ?? 0),
  };
}

/**
 * Giá trị dự phòng tối thiểu chỉ dùng khi build offline hoặc chưa kết nối Supabase.
 * Ở môi trường thật, mọi giá trị đều đọc trực tiếp từ DB qua RPC get_public_runtime_config().
 */
function buildEmptyOfflineFallback(): PublicRuntimeConfig {
  return {
    plans: {
      free: {
        code: 'free',
        name: 'Gói Free',
        invoiceLimit: 0,
        reconcileLimit: 0,
        historyMonths: 0,
        features: { ...DEFAULT_FREE_FEATURES },
        updatedAt: null,
      },
      pro: {
        code: 'pro',
        name: 'Gói Pro',
        invoiceLimit: null,
        reconcileLimit: null,
        historyMonths: null,
        features: { ...DEFAULT_PRO_FEATURES },
        updatedAt: null,
      },
    },
    prices: {
      month: 0,
      year: 0,
    },
    autoPromotions: {
      month: null,
      year: null,
    },
    settings: {
      maxFreeAccountsPerDevice: 0,
      allowSignups: true,
      maintenanceMode: { enabled: false, message: '' },
      topAnnouncement: { enabled: false, text: '', href: '', tone: 'info' },
      paymentOrderTtlMinutes: 15,
      currentTermsVersion: process.env.NEXT_PUBLIC_TERMS_VERSION || '2026-12-29',
      planChangeNotice: { enabled: false, title: '', body: '', effectiveAt: null },
    },
  };
}

async function fetchPublicRuntimeConfigUncached(): Promise<PublicRuntimeConfig> {
  const client = createStatelessPublicClient();
  if (!client) {
    return buildEmptyOfflineFallback();
  }

  const { data, error } = await client.rpc('get_public_runtime_config');
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return buildEmptyOfflineFallback();
  }

  const root = data as Record<string, unknown>;
  const plansObj = asObject(root.plans);
  const freeObj = asObject(plansObj.free);
  const proObj = asObject(plansObj.pro);
  const pricesObj = asObject(root.prices);
  const promosObj = asObject(root.auto_promotions);
  const settingsObj = asObject(root.settings);

  const maintenanceObj = asObject(settingsObj.maintenance_mode);
  const announcementObj = asObject(settingsObj.top_announcement);
  const noticeObj = asObject(settingsObj.plan_change_notice);

  const rawTone = String(announcementObj.tone ?? 'info');
  const tone =
    rawTone === 'warning' || rawTone === 'success' ? rawTone : 'info';

  return {
    plans: {
      free: {
        code: 'free',
        name: String(freeObj.name || 'Gói Free'),
        invoiceLimit: asNullableInt(freeObj.invoice_limit),
        reconcileLimit: asNullableInt(freeObj.reconcile_limit),
        historyMonths: asNullableInt(freeObj.history_months),
        features: parsePlanFeatures(freeObj.features, DEFAULT_FREE_FEATURES),
        updatedAt: typeof freeObj.updated_at === 'string' ? freeObj.updated_at : null,
      },
      pro: {
        code: 'pro',
        name: String(proObj.name || 'Gói Pro'),
        invoiceLimit: asNullableInt(proObj.invoice_limit),
        reconcileLimit: asNullableInt(proObj.reconcile_limit),
        historyMonths: asNullableInt(proObj.history_months),
        features: parsePlanFeatures(proObj.features, DEFAULT_PRO_FEATURES),
        updatedAt: typeof proObj.updated_at === 'string' ? proObj.updated_at : null,
      },
    },
    prices: {
      month: asPositiveInt(pricesObj.month, 0),
      year: asPositiveInt(pricesObj.year, 0),
    },
    autoPromotions: {
      month: parseAutoPromotion(promosObj.month),
      year: parseAutoPromotion(promosObj.year),
    },
    settings: {
      maxFreeAccountsPerDevice: asPositiveInt(
        settingsObj.max_free_accounts_per_device,
        0
      ),
      allowSignups:
        typeof settingsObj.allow_signups === 'boolean'
          ? settingsObj.allow_signups
          : true,
      maintenanceMode: {
        enabled: Boolean(maintenanceObj.enabled),
        message: String(maintenanceObj.message ?? ''),
      },
      topAnnouncement: {
        enabled: Boolean(announcementObj.enabled),
        text: String(announcementObj.text ?? ''),
        href: String(announcementObj.href ?? ''),
        tone,
      },
      paymentOrderTtlMinutes: Math.max(
        1,
        asPositiveInt(settingsObj.payment_order_ttl_minutes, 15)
      ),
      currentTermsVersion:
        typeof settingsObj.current_terms_version === 'string' &&
        settingsObj.current_terms_version.trim()
          ? settingsObj.current_terms_version.trim()
          : process.env.NEXT_PUBLIC_TERMS_VERSION || '2026-12-29',
      planChangeNotice: {
        enabled: Boolean(noticeObj.enabled),
        title: String(noticeObj.title ?? ''),
        body: String(noticeObj.body ?? ''),
        effectiveAt:
          typeof noticeObj.effective_at === 'string' ? noticeObj.effective_at : null,
      },
    },
  };
}

const getCachedPublicRuntimeConfig = unstable_cache(
  fetchPublicRuntimeConfigUncached,
  ['invocheck-public-runtime-config-v1'],
  {
    revalidate: 300,
    tags: [
      CONFIG_CACHE_TAGS.ALL,
      CONFIG_CACHE_TAGS.PLANS,
      CONFIG_CACHE_TAGS.PRICES,
      CONFIG_CACHE_TAGS.PROMOTIONS,
      CONFIG_CACHE_TAGS.SETTINGS,
      CONFIG_CACHE_TAGS.CONTENT,
    ],
  }
);

/**
 * Lấy cấu hình công khai đã cache theo tag; làm mới ngay khi admin lưu thay đổi.
 */
export async function getPublicRuntimeConfig(): Promise<PublicRuntimeConfig> {
  try {
    return await getCachedPublicRuntimeConfig();
  } catch {
    return fetchPublicRuntimeConfigUncached();
  }
}

async function fetchRuntimeRateConfigUncached(): Promise<RuntimeRateConfig> {
  const client = createStatelessPublicClient();
  if (!client) {
    return {
      maxAuthEmailsPerHour: 5,
      paymentOrderTtlMinutes: 15,
      maxDiscountPercent: 50,
    };
  }

  const { data } = await client.rpc('get_runtime_rate_config');
  const obj = asObject(data);
  return {
    maxAuthEmailsPerHour: Math.max(1, asPositiveInt(obj.max_auth_emails_per_hour, 5)),
    paymentOrderTtlMinutes: Math.max(
      1,
      asPositiveInt(obj.payment_order_ttl_minutes, 15)
    ),
    maxDiscountPercent: Math.min(
      100,
      Math.max(0, asPositiveInt(obj.max_discount_percent, 50))
    ),
  };
}

const getCachedRuntimeRateConfig = unstable_cache(
  fetchRuntimeRateConfigUncached,
  ['invocheck-runtime-rate-config-v1'],
  {
    revalidate: 300,
    tags: [CONFIG_CACHE_TAGS.ALL, CONFIG_CACHE_TAGS.SETTINGS],
  }
);

export async function getRuntimeRateConfig(): Promise<RuntimeRateConfig> {
  try {
    return await getCachedRuntimeRateConfig();
  } catch {
    return fetchRuntimeRateConfigUncached();
  }
}

/**
 * Làm mới ngay cache của landing, bảng giá, điều khoản và app sau khi admin lưu.
 */
export function revalidatePublicConfig(tags: ConfigCacheTag[] = []): void {
  const unique = new Set<ConfigCacheTag>([CONFIG_CACHE_TAGS.ALL, ...tags]);
  for (const tag of unique) {
    revalidateTag(tag);
  }
}

export interface PublishedCmsDocument {
  id: string;
  slug: 'faq' | 'terms' | 'privacy' | 'security';
  version: string;
  title: string;
  content: {
    body?: string;
    items?: Array<{ question: string; answer: string }>;
  };
  publishedAt: string | null;
  updatedAt: string;
}

async function fetchPublishedCmsUncached(
  slug: 'faq' | 'terms' | 'privacy' | 'security'
): Promise<PublishedCmsDocument | null> {
  const client = createStatelessPublicClient();
  if (!client) return null;

  const { data, error } = await client.rpc('get_published_cms_document', {
    p_slug: slug,
  });
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }

  const obj = data as Record<string, unknown>;
  if (typeof obj.id !== 'string') return null;
  return {
    id: obj.id,
    slug,
    version: String(obj.version ?? ''),
    title: String(obj.title ?? ''),
    content:
      obj.content && typeof obj.content === 'object' && !Array.isArray(obj.content)
        ? (obj.content as PublishedCmsDocument['content'])
        : {},
    publishedAt: typeof obj.published_at === 'string' ? obj.published_at : null,
    updatedAt: String(obj.updated_at ?? ''),
  };
}

export async function getPublishedCmsDocument(
  slug: 'faq' | 'terms' | 'privacy' | 'security'
): Promise<PublishedCmsDocument | null> {
  try {
    const cached = unstable_cache(
      () => fetchPublishedCmsUncached(slug),
      [`invocheck-cms-doc-${slug}-v1`],
      {
        revalidate: 300,
        tags: [CONFIG_CACHE_TAGS.ALL, CONFIG_CACHE_TAGS.CONTENT],
      }
    );
    return await cached();
  } catch {
    return fetchPublishedCmsUncached(slug);
  }
}
