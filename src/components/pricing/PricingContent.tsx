'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChevronDown, Lock, Minus, Tag } from 'lucide-react';
import type { BillingCycle } from '@/lib/billing/plans';
import {
  computeMonthlyEquivalent,
  computeYearlySavings,
  formatHistoryLabel,
  formatLimitLabel,
  type PublicRuntimeConfig,
} from '@/lib/config/types';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { formatDateTimeDisplay, formatNumber } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface PricingContentProps {
  isAuthenticated: boolean;
  runtimeConfig: PublicRuntimeConfig;
}

function ReceiptSawtoothEdge({ fill }: { fill: string }) {
  return (
    <svg
      viewBox="0 0 360 12"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="w-full h-3 block"
    >
      <path
        d="M0 0 H360 V2 L351 12 L342 2 L333 12 L324 2 L315 12 L306 2 L297 12 L288 2 L279 12 L270 2 L261 12 L252 2 L243 12 L234 2 L225 12 L216 2 L207 12 L198 2 L189 12 L180 2 L171 12 L162 2 L153 12 L144 2 L135 12 L126 2 L117 12 L108 2 L99 12 L90 2 L81 12 L72 2 L63 12 L54 2 L45 12 L36 2 L27 12 L18 2 L9 12 L0 2 Z"
        fill={fill}
      />
    </svg>
  );
}

export function PricingContent({
  isAuthenticated,
  runtimeConfig,
}: PricingContentProps) {
  const prefersReduced = useReducedMotion();
  const [cycle, setCycle] = useState<BillingCycle>('year');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const free = runtimeConfig.plans.free;
  const pro = runtimeConfig.plans.pro;

  const listAmount = cycle === 'year' ? runtimeConfig.prices.year : runtimeConfig.prices.month;
  const activePromo =
    cycle === 'year'
      ? runtimeConfig.autoPromotions.year
      : runtimeConfig.autoPromotions.month;
  const finalAmount = activePromo ? activePromo.finalAmount : listAmount;
  const hasRealDiscount = Boolean(activePromo && finalAmount < listAmount);

  const yearEffective = runtimeConfig.autoPromotions.year
    ? runtimeConfig.autoPromotions.year.finalAmount
    : runtimeConfig.prices.year;
  const yearSavings = computeYearlySavings(runtimeConfig.prices.month, yearEffective);
  const monthlyEq = computeMonthlyEquivalent(yearEffective);

  const freeInvoiceLabel =
    free.invoiceLimit === null ? 'Không giới hạn' : `${free.invoiceLimit} (trọn đời)`;
  const freeReconcileLabel =
    free.reconcileLimit === null ? 'Không giới hạn' : `${free.reconcileLimit} (trọn đời)`;
  const freeHistoryLabel = formatHistoryLabel(free.historyMonths);
  const proHistoryLabel = formatHistoryLabel(pro.historyMonths);

  const freeViewsCardText = [
    free.features.view_table || free.features.raw_sheet ? 'Dải' : 'Dải đối chiếu',
    free.features.view_table ? 'Bảng' : null,
    free.features.raw_sheet ? 'Sheet' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const proViewsCardText = [
    pro.features.view_table || pro.features.raw_sheet ? 'Dải' : 'Dải đối chiếu',
    pro.features.view_table ? 'Bảng' : null,
    pro.features.raw_sheet ? 'Sheet' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const freeViewsText = [
    'Dải đối chiếu',
    free.features.view_table ? 'Dạng bảng' : null,
    free.features.raw_sheet ? 'Sheet' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const proViewsText = [
    'Dải đối chiếu',
    pro.features.view_table ? 'Dạng bảng' : null,
    pro.features.raw_sheet ? 'Sheet' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const freeItems = [
    { label: 'Hoá đơn lưu trữ', value: freeInvoiceLabel },
    { label: 'Lượt đối chiếu Excel', value: freeReconcileLabel },
    { label: 'Chế độ xem kết quả', value: freeViewsCardText },
    { label: 'Lịch sử đối chiếu', value: freeHistoryLabel },
    { label: 'Xuất Excel & copy kế toán', value: free.features.custom_export ? 'Tuỳ chỉnh' : 'Mẫu chuẩn' },
    { label: 'Dùng nhiều máy, sao lưu & xoá', value: 'Có' },
  ];

  const proItems = [
    {
      label: 'Hoá đơn lưu trữ',
      value: formatLimitLabel(pro.invoiceLimit, 'hoá đơn'),
    },
    {
      label: 'Lượt đối chiếu Excel',
      value: formatLimitLabel(pro.reconcileLimit, 'lượt'),
    },
    { label: 'Chế độ xem kết quả', value: proViewsCardText },
    { label: 'Lịch sử đối chiếu', value: proHistoryLabel },
    {
      label: 'Tìm hoá đơn thiếu ở sheet khác',
      value: pro.features.search_sheets ? 'Mở khoá' : 'Khoá',
    },
    {
      label: 'Sửa Số HĐ, Ký hiệu, MST bán',
      value: pro.features.edit_invoice_identity ? 'Có' : 'Khoá',
    },
  ];

  const comparisonRows: Array<{
    feature: string;
    free: string;
    pro: string;
    proHighlight?: boolean;
  }> = [
    {
      feature: 'Giá dịch vụ',
      free: '0đ',
      pro: `${formatNumber(runtimeConfig.prices.month)}đ/tháng hoặc ${formatNumber(runtimeConfig.prices.year)}đ/năm`,
    },
    {
      feature: 'Số hoá đơn lưu trên tài khoản',
      free:
        free.invoiceLimit === null
          ? 'Không giới hạn'
          : `${free.invoiceLimit} (tính trọn đời, không reset)`,
      pro: formatLimitLabel(pro.invoiceLimit, 'hoá đơn'),
      proHighlight: true,
    },
    {
      feature: 'Lượt đối chiếu với Excel kế toán',
      free:
        free.reconcileLimit === null
          ? 'Không giới hạn'
          : `${free.reconcileLimit} (tính trọn đời, không reset)`,
      pro: formatLimitLabel(pro.reconcileLimit, 'lượt'),
      proHighlight: true,
    },
    {
      feature: 'Chế độ xem kết quả đối chiếu',
      free: freeViewsText,
      pro: proViewsText,
      proHighlight: true,
    },
    {
      feature: 'Lịch sử đối chiếu đã lưu',
      free: freeHistoryLabel,
      pro: proHistoryLabel,
    },
    {
      feature: 'Xuất Excel & copy tin nhắn gửi kế toán',
      free: free.features.custom_export ? 'Tuỳ chỉnh' : 'Mẫu chuẩn',
      pro: pro.features.custom_export ? 'Tuỳ chỉnh & mẫu chuẩn' : 'Mẫu chuẩn',
    },
    {
      feature: 'Tìm hoá đơn thiếu ở sheet tháng khác',
      free: free.features.search_sheets ? 'Có' : 'Khoá',
      pro: pro.features.search_sheets ? 'Có' : 'Khoá',
      proHighlight: pro.features.search_sheets,
    },
    {
      feature: 'Sửa số HĐ, ký hiệu, MST người bán sau khi lưu',
      free: free.features.edit_invoice_identity ? 'Có' : 'Khoá',
      pro: pro.features.edit_invoice_identity ? 'Có' : 'Khoá',
    },
    {
      feature: 'Đồng bộ nhiều máy, sao lưu, khôi phục, xoá dữ liệu',
      free: 'Có',
      pro: 'Có',
    },
  ];

  const freeSummaryPhrase = `${formatLimitLabel(free.invoiceLimit, 'hoá đơn')} và ${formatLimitLabel(free.reconcileLimit, 'lượt đối chiếu')}`;

  const pricingFaqs = [
    {
      q: `Lượt miễn phí (${freeSummaryPhrase}) được tính thế nào?`,
      a: 'Mỗi hoá đơn được tính khi bạn lưu thành công (nhập tay hay nạp từ file sao lưu cũng tính như tải PDF). Hoá đơn trùng sẽ bị bỏ qua và không mất lượt. Một lượt đối chiếu tính khi bạn đối chiếu với một file Excel hoặc trang tính mới trong kỳ mới — còn lọc lại, đổi tên nhân viên, đổi Trước/Sau VAT hay mở xem lại kết quả cũ đều không mất thêm lượt.',
    },
    {
      q: 'Xoá hoá đơn có được hoàn lại lượt miễn phí không?',
      a: 'Không. Lượt miễn phí tính trọn đời theo tài khoản để tránh việc xoá đi nạp lại liên tục. Tuy nhiên nếu quá trình đối chiếu bị lỗi mạng hoặc sự cố kỹ thuật, bạn sẽ không bị trừ lượt.',
    },
    {
      q: 'Gói Pro có tự động gia hạn hay trừ tiền thẻ không?',
      a: 'Không. Bạn thanh toán bằng chuyển khoản QR qua payOS theo từng kỳ 1 tháng hoặc 1 năm. Khi gần hết hạn, bạn tự quyết định gia hạn nếu cần — thời gian mới sẽ được cộng nối tiếp vào ngày hết hạn cũ.',
    },
    {
      q: 'Khi hết hạn Pro thì dữ liệu hoá đơn của tôi có bị mất không?',
      a: 'Không bao giờ mất. Toàn bộ hoá đơn và lịch sử đối chiếu vẫn còn nguyên; bạn vẫn xem, tải file Excel sao lưu và xoá bình thường. Chỉ phần thêm hoá đơn mới hoặc chạy đối chiếu mới sẽ quay về giới hạn gói miễn phí.',
    },
    {
      q: 'Chính sách hoàn tiền như thế nào?',
      a: 'Đang cập nhật. Nếu gặp sự cố thanh toán như chuyển nhầm số tiền hoặc đã trừ tiền nhưng gói chưa kích hoạt, bạn hãy gửi yêu cầu ở mục Hỗ trợ thanh toán để được xử lý ngay.',
    },
  ];

  const proCheckoutHref = isAuthenticated
    ? `/app/checkout?cycle=${cycle}`
    : `/sign-in?next=${encodeURIComponent(`/app/checkout?cycle=${cycle}`)}`;

  return (
    <div className="landing-container pt-12 sm:pt-16 pb-20 space-y-20">
      {/* Header & Công tắc Tháng/Năm */}
      <section className="text-center max-w-3xl mx-auto space-y-6">
        <p className="landing-eyebrow text-ledger">BẢNG GIÁ MINH BẠCH</p>
        <h1 className="landing-display text-ink">
          Trả tiền khi bạn thấy nó đáng.
        </h1>
        <p className="landing-lead text-muted max-w-[54ch] mx-auto">
          Bắt đầu miễn phí với {freeSummaryPhrase} trọn đời. Không hỏi thẻ,
          không tự động gia hạn.
        </p>

        {/* Công tắc Tháng / Năm với nền trượt spring 500/40 */}
        <div className="pt-2 flex flex-col items-center gap-2.5">
          <div
            role="radiogroup"
            aria-label="Chọn chu kỳ thanh toán"
            className="inline-flex items-center p-1 rounded-[10px] border border-line bg-surface shadow-[0_1px_2px_rgb(20_33_28/0.05)]"
          >
            {(['month', 'year'] as BillingCycle[]).map((opt) => {
              const active = cycle === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCycle(opt)}
                  className={cn(
                    'relative h-10 px-5 rounded-[8px] text-[14px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-2',
                    active ? 'text-[#FFFDF8]' : 'text-muted hover:text-ink'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="pricing-cycle-pill"
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 500, damping: 40 }
                      }
                      className="absolute inset-0 rounded-[8px] bg-ink"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">
                    {opt === 'month' ? 'Theo tháng' : 'Theo năm'}
                  </span>
                  {opt === 'year' && yearSavings > 0 && (
                    <span
                      className={cn(
                        'relative z-10 font-mono text-[11px] px-1.5 py-0.5 rounded-[5px]',
                        active
                          ? 'bg-lime text-[#14211C] font-semibold'
                          : 'bg-ledger-soft text-ledger font-semibold'
                      )}
                    >
                      Tiết kiệm {formatNumber(yearSavings)}đ
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[13px] text-muted">
            {cycle === 'year'
              ? `${formatNumber(finalAmount)}đ/năm (tương đương ~${formatNumber(monthlyEq)}đ/tháng)${yearSavings > 0 ? ` — tiết kiệm ${formatNumber(yearSavings)}đ so với trả từng tháng.` : '.'}`
              : `${formatNumber(finalAmount)}đ/tháng — phù hợp dùng thử chuyên sâu trong mùa chốt sổ.`}
          </p>
        </div>
      </section>

      {/* Hai card dạng tờ hoá đơn răng cưa */}
      <section aria-label="Các gói dịch vụ" className="max-w-4xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Card Free */}
          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: -22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.6, delay: 0.12, ease: LEDGER_EASE }
            }
            className="order-2 lg:order-1 drop-shadow-[0_12px_28px_rgb(20_33_28/0.07)]"
          >
            <div className="rounded-t-[12px] border border-b-0 border-line bg-surface p-7 sm:p-8 space-y-6 overflow-hidden">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                    PHIẾU DÙNG THỬ
                  </p>
                  <h2 className="font-display text-[28px] font-semibold text-ink mt-1">
                    {free.name}
                  </h2>
                  <p className="text-[14px] text-muted mt-1">
                    Đủ để kiểm thử thực tế với bộ hoá đơn và file Excel của bạn.
                  </p>
                </div>
              </div>

              <ul className="space-y-3 pt-2 border-t border-dashed border-line">
                {freeItems.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-baseline justify-between gap-2 text-[14px] min-w-0"
                  >
                    <span className="text-muted shrink-0">{item.label}</span>
                    <span
                      aria-hidden="true"
                      className="flex-1 min-w-[12px] border-b border-dotted border-line-strong mx-1"
                    />
                    <span className="font-medium text-ink text-right min-w-0 break-words">
                      {item.value}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="pt-4 border-t border-dashed border-line flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-muted">
                  TỔNG CỘNG
                </span>
                <div className="text-right">
                  <span className="font-mono text-[34px] font-semibold text-ink tabular-nums">
                    0đ
                  </span>
                  <span className="block text-[12px] text-muted">
                    Miễn phí trọn đời theo hạn mức
                  </span>
                </div>
              </div>

              <Link
                href={isAuthenticated ? '/app' : '/sign-up'}
                className="w-full h-11 rounded-[8px] border border-line-strong bg-paper hover:border-ink text-ink text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>{isAuthenticated ? 'Vào ứng dụng' : 'Đăng ký miễn phí'}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </Link>
            </div>
            <ReceiptSawtoothEdge fill="#FFFDF8" />
          </motion.div>

          {/* Card Pro */}
          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: -26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.6, delay: 0, ease: LEDGER_EASE }
            }
            className="order-1 lg:order-2 lg:-mt-4 drop-shadow-[0_24px_48px_rgb(20_33_28/0.22)]"
          >
            <div className="relative rounded-t-[12px] border border-b-0 border-white/15 bg-ink text-paper p-7 sm:p-8 space-y-6 overflow-hidden">
              <div
                className="absolute right-6 top-6 rotate-[-6deg] rounded-[6px] border-2 border-lime px-2.5 py-1 font-mono text-[11px] font-bold tracking-[0.14em] text-lime uppercase"
                aria-label="Gói đề xuất"
              >
                ĐỀ XUẤT
              </div>

              <div className="pr-24">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-lime/90">
                  SỔ CHỐT CUỐI THÁNG
                </p>
                <h2 className="font-display text-[28px] font-semibold text-[#FFFDF8] mt-1">
                  {pro.name}
                </h2>
                <p className="text-[14px] text-paper/75 mt-1">
                  Không giới hạn hoá đơn, đối chiếu mọi tháng và mở đủ công cụ rà soát.
                </p>
              </div>

              <ul className="space-y-3 pt-2 border-t border-dashed border-white/20">
                {proItems.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-baseline justify-between gap-2 text-[14px] min-w-0"
                  >
                    <span className="text-paper/80 shrink-0">{item.label}</span>
                    <span
                      aria-hidden="true"
                      className="flex-1 min-w-[12px] border-b border-dotted border-white/25 mx-1"
                    />
                    <span className="font-semibold text-[#FFFDF8] text-right min-w-0 break-words">
                      {item.value}
                    </span>
                  </li>
                ))}
              </ul>

              {hasRealDiscount && activePromo && (
                <div className="rounded-[8px] border border-lime/30 bg-lime/10 px-3.5 py-2.5 text-[12px] text-paper/90 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-lime">
                    <Tag className="w-3.5 h-3.5" />
                    <span>{activePromo.name}</span>
                  </div>
                  <p className="text-paper/75">
                    Giảm {formatNumber(activePromo.discountAmount)}đ từ giá niêm yết{' '}
                    {formatNumber(listAmount)}đ · Áp dụng đến{' '}
                    <span className="font-mono">
                      {formatDateTimeDisplay(activePromo.endsAt)}
                    </span>
                    {activePromo.remainingUses !== null
                      ? ` · Còn ${activePromo.remainingUses} lượt`
                      : ''}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-dashed border-white/20 flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-paper/70">
                  TỔNG THANH TOÁN
                </span>
                <div className="text-right">
                  {hasRealDiscount && (
                    <span className="block font-mono text-[15px] text-paper/55 line-through tabular-nums">
                      {formatNumber(listAmount)}đ
                    </span>
                  )}
                  <div className="font-mono text-[34px] font-semibold text-[#FFFDF8] tabular-nums">
                    <RollingNumber
                      value={finalAmount}
                      duration={0.45}
                      formatter={(v) => `${formatNumber(v)}đ`}
                    />
                  </div>
                  <span className="block text-[12px] text-lime">
                    {cycle === 'year'
                      ? yearSavings > 0
                        ? `Mỗi năm · Tiết kiệm ${formatNumber(yearSavings)}đ`
                        : 'Mỗi năm · Không tự gia hạn'
                      : 'Mỗi tháng · Không tự gia hạn'}
                  </span>
                </div>
              </div>

              <Link
                href={proCheckoutHref}
                className="w-full h-11 rounded-[8px] bg-lime hover:bg-[#d5f784] text-[#14211C] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {cycle === 'year'
                    ? `Nâng cấp Pro Năm (${formatNumber(finalAmount)}đ)`
                    : `Nâng cấp Pro Tháng (${formatNumber(finalAmount)}đ)`}
                </span>
                <ArrowRight className="w-4 h-4" strokeWidth={2.1} />
              </Link>
            </div>
            <ReceiptSawtoothEdge fill="#14211C" />
          </motion.div>
        </div>
      </section>

      {/* Bảng so sánh chi tiết */}
      <section aria-labelledby="compare-heading" className="max-w-4xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <p className="landing-eyebrow text-ledger">SO SÁNH CHI TIẾT</p>
          <h2 id="compare-heading" className="landing-h2 text-ink">
            Mọi quyền lợi của Free và Pro
          </h2>
        </div>

        <div className="rounded-[12px] border border-line bg-surface overflow-x-auto shadow-[0_1px_2px_rgb(20_33_28/0.05)]">
          <table className="w-full text-left border-collapse text-[14px] min-w-[540px]">
            <thead>
              <tr className="bg-paper border-b border-line">
                <th className="py-3.5 px-5 font-semibold text-ink">Quyền lợi</th>
                <th className="py-3.5 px-4 font-semibold text-muted w-[28%]">
                  {free.name}
                </th>
                <th className="py-3.5 px-5 font-semibold text-ledger w-[32%] bg-ledger-soft/45">
                  {pro.name}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {comparisonRows.map((row) => (
                <tr key={row.feature} className="hover:bg-paper/50 transition-colors">
                  <td className="py-3.5 px-5 font-medium text-ink">{row.feature}</td>
                  <td className="py-3.5 px-4 text-muted">
                    {row.free === 'Khoá' ? (
                      <span className="inline-flex items-center gap-1.5 text-muted/80">
                        <Lock className="w-3.5 h-3.5" strokeWidth={1.9} />
                        Khoá
                      </span>
                    ) : row.free === 'Có' ? (
                      <span className="inline-flex items-center gap-1.5 text-ink">
                        <Check className="w-4 h-4 text-ledger" strokeWidth={2.2} />
                        Có
                      </span>
                    ) : (
                      row.free
                    )}
                  </td>
                  <td
                    className={cn(
                      'py-3.5 px-5 bg-ledger-soft/20',
                      row.proHighlight ? 'font-semibold text-ledger' : 'text-ink'
                    )}
                  >
                    {row.pro === 'Có' ? (
                      <span className="inline-flex items-center gap-1.5 text-ledger font-semibold">
                        <Check className="w-4 h-4" strokeWidth={2.3} />
                        Có
                      </span>
                    ) : row.pro === '—' ? (
                      <Minus className="w-4 h-4 text-muted" />
                    ) : (
                      row.pro
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* FAQ Bảng giá */}
      <section aria-labelledby="pricing-faq-heading" className="max-w-3xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <p className="landing-eyebrow text-ledger">CÂU HỎI THƯỜNG GẶP</p>
          <h2 id="pricing-faq-heading" className="landing-h2 text-ink">
            Rõ ràng trước khi thanh toán
          </h2>
        </div>

        <div className="rounded-[12px] border border-line bg-surface divide-y divide-line overflow-hidden">
          {pricingFaqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left text-[15px] font-semibold text-ink hover:bg-paper/60 transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 text-muted shrink-0 transition-transform duration-200',
                      isOpen && 'rotate-180 text-ledger'
                    )}
                    strokeWidth={2}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-[14px] leading-[1.7] text-muted">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
