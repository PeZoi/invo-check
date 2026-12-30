import type { BillingCycle, PlanFeatures } from '@/lib/config/types';

export interface AdminOverviewData {
  kpis: {
    monthlyRevenue: number;
    activeProCount: number;
    totalUsers: number;
    newUsers7d: number;
    ticketsDueSoon: number;
    conversionRate: number;
  };
  revenue30d: Array<{
    date: string;
    label: string;
    revenue: number;
    orders: number;
  }>;
  funnel: Array<{
    key: string;
    label: string;
    count: number;
  }>;
  actionRequired: {
    reviewOrders: number;
    overdueTickets: number;
    proExpiring7d: number;
    webhookErrors7d: number;
  };
  generatedAt: string;
}

export interface AdminUserRow {
  userId: string;
  username: string;
  isAdmin: boolean;
  plan: 'free' | 'pro';
  proEndsAt: string | null;
  invoicesUsed: number;
  bonusInvoices: number;
  invoiceLimit: number | null;
  reconciliationsUsed: number;
  bonusReconciliations: number;
  reconcileLimit: number | null;
  freeGranted: boolean;
  lockedAt: string | null;
  lockReason: string | null;
  createdAt: string;
  lastActiveAt: string;
  storedInvoicesCount: number;
  storedReconciliationsCount: number;
  deviceCount: number;
  paidOrdersCount: number;
}

export interface AdminOrderEvent {
  reference: string;
  amount: number;
  receivedAt: string;
}

export interface AdminOrderRow {
  orderCode: number;
  userId: string | null;
  username: string | null;
  cycle: BillingCycle;
  listAmount: number;
  discountAmount: number;
  amount: number;
  refundedAmount: number;
  refundedAt: string | null;
  status: 'pending' | 'paid' | 'cancelled' | 'expired' | 'review';
  promotionId: string | null;
  promoCode: string | null;
  promoName: string | null;
  adminNote: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  events: AdminOrderEvent[];
}

export interface AdminPlanRow {
  code: 'free' | 'pro';
  name: string;
  invoiceLimit: number | null;
  reconcileLimit: number | null;
  historyMonths: number | null;
  features: PlanFeatures;
  updatedAt: string;
}

export interface AdminPriceRow {
  id: string;
  planCode: string;
  cycle: BillingCycle;
  amount: number;
  activeFrom: string;
  createdAt: string;
  state: 'active' | 'scheduled' | 'past';
}

export interface LimitImpactPreview {
  affectedInvoices: number;
  affectedReconciles: number;
  affectedTotal: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminPromotionRow {
  id: string;
  code: string | null;
  name: string;
  kind: 'percent' | 'amount';
  value: number;
  cycles: BillingCycle[];
  startsAt: string;
  endsAt: string;
  maxUses: number | null;
  perUser: number;
  used: number;
  enabled: boolean;
  state: 'running' | 'upcoming' | 'disabled' | 'ended';
  createdAt: string;
  updatedAt: string;
}

export interface AdminPromotionUsageRow {
  orderCode: number;
  userId: string | null;
  username: string | null;
  cycle: BillingCycle;
  listAmount: number;
  discountAmount: number;
  amount: number;
  status: 'pending' | 'paid' | 'cancelled' | 'expired' | 'review';
  paidAt: string | null;
  createdAt: string;
}

export interface AdminPromotionUsageResult extends PaginatedResult<AdminPromotionUsageRow> {
  summary: {
    paidCount: number;
    holdingCount: number;
    releasedCount: number;
    uniqueUsers: number;
    totalDiscountPaid: number;
    totalRevenuePaid: number;
  };
}

export type CmsSlug = 'faq' | 'terms' | 'privacy' | 'security';

export interface AdminCmsDocumentRow {
  id: string;
  slug: CmsSlug;
  version: string;
  status: 'draft' | 'published' | 'archived';
  title: string;
  content: {
    body?: string;
    items?: Array<{ question: string; answer: string }>;
  };
  publishedAt: string | null;
  updatedByUsername: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityDeviceAccountRow {
  userId: string;
  username: string;
  grantedFree: boolean;
  currentFreeGranted: boolean;
  createdAt: string;
}

export interface SecurityDeviceRow {
  deviceId: string;
  shortHash: string;
  createdAt: string;
  totalAccounts: number;
  grantedAccounts: number;
  blockedAccounts: number;
  accounts: SecurityDeviceAccountRow[];
}

export interface SecurityClaimRow {
  claimHash: string;
  userId: string;
  username: string;
  createdAt: string;
}

export interface SecurityEventRow {
  id: number;
  eventType: string;
  actorRef: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface AdminSecurityOverview {
  stats: {
    devicesHit: number;
    maxPerDevice: number;
    claimsTotal: number;
    signinFailed7d: number;
    emails7d: number;
  };
  tab: 'devices' | 'claims' | 'signin_failed' | 'emails' | 'claim_rejected';
  devices: SecurityDeviceRow[];
  claims: SecurityClaimRow[];
  events: SecurityEventRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminSettingEntry {
  key: string;
  value: unknown;
  isPublic: boolean;
  updatedAt: string;
}

export interface AdminMemberRow {
  userId: string;
  username: string;
  createdAt: string;
}

export interface AdminAuditLogRow {
  id: number;
  adminId: string;
  adminUsername: string;
  action: string;
  target: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  createdAt: string;
}

