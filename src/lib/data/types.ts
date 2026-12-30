import type { AppSettings, Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';

export const FREE_INVOICE_LIMIT = 30;
export const FREE_RECONCILIATION_LIMIT = 2;

export type DataErrorCode =
  | 'UNAUTHENTICATED'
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
  invoicesLimit: number;
  reconciliationsUsed: number;
  reconciliationsLimit: number;
  freeGranted: boolean;
}

export interface AccountSnapshot {
  userId: string;
  username: string;
  isAdmin: boolean;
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
  invoices: Invoice[];
  settings: AppSettings;
  reconciliationHistory: ReconciliationSummarySnapshot[];
  paymentOrders: PaymentOrderSummary[];
}

export const EMPTY_PLAN_SNAPSHOT: PlanSnapshot = {
  isPro: false,
  proEndsAt: null,
  invoicesUsed: 0,
  invoicesLimit: FREE_INVOICE_LIMIT,
  reconciliationsUsed: 0,
  reconciliationsLimit: FREE_RECONCILIATION_LIMIT,
  freeGranted: true,
};
