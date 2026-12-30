import type { AppSettings, Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import {
  DEFAULT_FREE_FEATURES,
  type PlanFeatures,
  type PublicRuntimeConfig,
} from '@/lib/config/types';

export type DataErrorCode =
  | 'UNAUTHENTICATED'
  | 'ACCOUNT_LOCKED'
  | 'QUOTA_INVOICES'
  | 'QUOTA_RECONCILIATIONS'
  | 'QUOTA_DEVICE'
  | 'INVOICE_CLAIMED'
  | 'FREE_CANNOT_EDIT_INVOICE_IDENTITY'
  | 'VALIDATION'
  | 'NETWORK'
  | 'UNKNOWN';

export type DataActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; code: DataErrorCode; error: string };

export interface PlanSnapshot {
  isPro: boolean;
  proEndsAt: string | null;
  invoicesUsed: number;
  invoicesLimit: number | null;
  bonusInvoices: number;
  reconciliationsUsed: number;
  reconciliationsLimit: number | null;
  bonusReconciliations: number;
  historyMonths: number | null;
  features: PlanFeatures;
  freeGranted: boolean;
}

export interface AccountSnapshot {
  userId: string;
  username: string;
  isAdmin: boolean;
  lockedAt: string | null;
  lockReason: string | null;
  lastBackupAt: string | null;
  termsVersion: string | null;
  consentedAt: string | null;
  needsTermsReconsent: boolean;
  recoveryEmail: {
    masked: string;
    verified: boolean;
  } | null;
}

export interface PaymentOrderSummary {
  orderCode: number;
  cycle: 'month' | 'year';
  listAmount: number;
  discountAmount: number;
  amount: number;
  status: 'pending' | 'paid' | 'cancelled' | 'expired' | 'review';
  createdAt: string;
  paidAt: string | null;
  expiresAt: string;
}

export interface AppBootstrapData {
  authenticated: boolean;
  account: AccountSnapshot | null;
  plan: PlanSnapshot;
  runtimeConfig: PublicRuntimeConfig;
  invoices: Invoice[];
  settings: AppSettings;
  reconciliationHistory: ReconciliationSummarySnapshot[];
  paymentOrders: PaymentOrderSummary[];
}

export function buildGuestPlanSnapshot(config: PublicRuntimeConfig): PlanSnapshot {
  return {
    isPro: false,
    proEndsAt: null,
    invoicesUsed: 0,
    invoicesLimit: config.plans.free.invoiceLimit,
    bonusInvoices: 0,
    reconciliationsUsed: 0,
    reconciliationsLimit: config.plans.free.reconcileLimit,
    bonusReconciliations: 0,
    historyMonths: config.plans.free.historyMonths,
    features: { ...config.plans.free.features },
    freeGranted: true,
  };
}

export const EMPTY_PLAN_SNAPSHOT: PlanSnapshot = {
  isPro: false,
  proEndsAt: null,
  invoicesUsed: 0,
  invoicesLimit: null,
  bonusInvoices: 0,
  reconciliationsUsed: 0,
  reconciliationsLimit: null,
  bonusReconciliations: 0,
  historyMonths: null,
  features: { ...DEFAULT_FREE_FEATURES },
  freeGranted: true,
};
