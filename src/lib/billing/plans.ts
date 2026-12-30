export type BillingCycle = 'month' | 'year';

export interface BillingPlanConfig {
  cycle: BillingCycle;
  name: string;
  shortLabel: string;
  amount: number;
  durationLabel: string;
  savingsAmount: number;
}

/**
 * Nguồn sự thật duy nhất cho giá gói Pro (máy chủ luôn tự quyết số tiền từ bảng này,
 * tuyệt đối không nhận số tiền từ client).
 */
export const PRO_PLANS: Record<BillingCycle, BillingPlanConfig> = {
  month: {
    cycle: 'month',
    name: 'InvoCheck Pro — 1 tháng',
    shortLabel: 'Pro Tháng',
    amount: 79_000,
    durationLabel: '1 tháng (không tự gia hạn)',
    savingsAmount: 0,
  },
  year: {
    cycle: 'year',
    name: 'InvoCheck Pro — 1 năm',
    shortLabel: 'Pro Năm',
    amount: 790_000,
    durationLabel: '12 tháng (không tự gia hạn)',
    savingsAmount: 158_000,
  },
};

export function parseBillingCycle(raw: string | null | undefined): BillingCycle {
  return raw === 'year' ? 'year' : 'month';
}
