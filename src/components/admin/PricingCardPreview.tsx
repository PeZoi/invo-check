'use client';

import React from 'react';
import { Check } from 'lucide-react';
import {
  computeYearlySavings,
  formatHistoryLabel,
  formatLimitLabel,
  type PlanFeatures,
} from '@/lib/config/types';
import { formatNumber } from '@/lib/utils/format';

interface PricingCardPreviewProps {
  freePlan: {
    name: string;
    invoiceLimit: number | null;
    reconcileLimit: number | null;
    historyMonths: number | null;
    features: PlanFeatures;
  };
  proPlan: {
    name: string;
    invoiceLimit: number | null;
    reconcileLimit: number | null;
    historyMonths: number | null;
    features: PlanFeatures;
  };
  monthAmount: number;
  yearAmount: number;
}

/**
 * Khung xem trước trực tiếp thẻ giá như người dùng sẽ thấy trên /pricing.
 */
export function PricingCardPreview({
  freePlan,
  proPlan,
  monthAmount,
  yearAmount,
}: PricingCardPreviewProps) {
  const savings = computeYearlySavings(monthAmount, yearAmount);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted font-semibold">
          XEM TRƯỚC THẺ GIÁ NGƯỜI DÙNG THẤY
        </span>
        <span className="text-[11px] text-muted">/pricing</span>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {/* Preview Free */}
        <div className="rounded-[12px] border border-line bg-surface p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                PHIẾU DÙNG THỬ
              </div>
              <div className="font-display text-[20px] font-semibold text-ink">
                {freePlan.name}
              </div>
            </div>
            <span className="font-mono text-[24px] font-semibold text-ink tabular-nums">
              0đ
            </span>
          </div>
          <ul className="space-y-1.5 text-[12px] text-ink border-t border-dashed border-line pt-2.5">
            <li className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-ledger shrink-0" />
              <span>
                {formatLimitLabel(freePlan.invoiceLimit, 'hoá đơn')} ·{' '}
                {formatLimitLabel(freePlan.reconcileLimit, 'lượt đối chiếu')}
              </span>
            </li>
            <li className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-ledger shrink-0" />
              <span>Lịch sử: {formatHistoryLabel(freePlan.historyMonths)}</span>
            </li>
          </ul>
        </div>

        {/* Preview Pro */}
        <div className="rounded-[12px] border border-ink bg-ink text-paper p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-lime">
                SỔ CHỐT CUỐI THÁNG
              </div>
              <div className="font-display text-[20px] font-semibold text-[#FFFDF8]">
                {proPlan.name}
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-[22px] font-semibold text-[#FFFDF8] tabular-nums">
                {formatNumber(monthAmount)}đ
                <span className="text-[11px] font-normal text-paper/65">/tháng</span>
              </div>
              <div className="font-mono text-[12px] text-lime tabular-nums">
                {formatNumber(yearAmount)}đ/năm
                {savings > 0 ? ` (tiết kiệm ${formatNumber(savings)}đ)` : ''}
              </div>
            </div>
          </div>

          <ul className="space-y-1.5 text-[12px] text-[#FFFDF8] border-t border-dashed border-white/20 pt-2.5">
            <li className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-lime shrink-0" />
              <span>
                {formatLimitLabel(proPlan.invoiceLimit, 'hoá đơn')} ·{' '}
                {formatLimitLabel(proPlan.reconcileLimit, 'lượt đối chiếu')}
              </span>
            </li>
            <li className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-lime shrink-0" />
              <span>
                Tính năng:{' '}
                {[
                  proPlan.features.view_table ? 'Dạng bảng' : null,
                  proPlan.features.raw_sheet ? 'Sheet gốc' : null,
                  proPlan.features.search_sheets ? 'Tìm sheet khác' : null,
                  proPlan.features.custom_export ? 'Xuất tuỳ chỉnh' : null,
                ]
                  .filter(Boolean)
                  .join(', ') || 'Cơ bản'}
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
