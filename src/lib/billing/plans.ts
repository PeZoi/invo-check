export type BillingCycle = 'month' | 'year';

export interface BillingPlanMeta {
  cycle: BillingCycle;
  name: string;
  shortLabel: string;
  durationLabel: string;
}

export function getProPlanMeta(cycle: BillingCycle): BillingPlanMeta {
  if (cycle === 'year') {
    return {
      cycle: 'year',
      name: 'InvoCheck Pro — 1 năm',
      shortLabel: 'Pro Năm',
      durationLabel: '12 tháng (không tự gia hạn)',
    };
  }
  return {
    cycle: 'month',
    name: 'InvoCheck Pro — 1 tháng',
    shortLabel: 'Pro Tháng',
    durationLabel: '1 tháng (không tự gia hạn)',
  };
}

export function parseBillingCycle(raw: string | null | undefined): BillingCycle {
  return raw === 'year' ? 'year' : 'month';
}
