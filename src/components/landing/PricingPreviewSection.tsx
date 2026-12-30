import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { RevealOnScroll } from '@/components/landing/RevealOnScroll';
import {
  computeYearlySavings,
  formatHistoryLabel,
  formatLimitLabel,
  type PublicRuntimeConfig,
} from '@/lib/config/types';
import { formatDateDisplay, formatNumber } from '@/lib/utils/format';

export function PricingPreviewSection({
  runtimeConfig,
}: {
  runtimeConfig: PublicRuntimeConfig;
}) {
  const free = runtimeConfig.plans.free;
  const monthList = runtimeConfig.prices.month;
  const yearList = runtimeConfig.prices.year;
  const monthPromo = runtimeConfig.autoPromotions.month;
  const yearPromo = runtimeConfig.autoPromotions.year;
  const monthFinal = monthPromo ? monthPromo.finalAmount : monthList;
  const yearFinal = yearPromo ? yearPromo.finalAmount : yearList;
  const yearlySavings = computeYearlySavings(monthList, yearFinal);

  const freeInvoiceText = formatLimitLabel(free.invoiceLimit, 'hoá đơn');
  const freeReconcileText = formatLimitLabel(free.reconcileLimit, 'lượt đối chiếu');
  const freeHistoryText = formatHistoryLabel(free.historyMonths).toLowerCase();

  return (
    <section
      id="bang-gia"
      aria-labelledby="pricing-preview-heading"
      className="landing-section-space scroll-mt-16 border-b border-line bg-paper md:scroll-mt-[72px]"
    >
      <div className="landing-container">
        <RevealOnScroll className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-[56ch]">
            <div className="inline-flex items-center gap-2.5">
              <span aria-hidden="true" className="h-[2px] w-6 bg-ledger" />
              <p className="landing-eyebrow text-ledger">BẢNG GIÁ RÚT GỌN</p>
            </div>
            <h2 id="pricing-preview-heading" className="landing-h2 mt-4 text-ink">
              Trả tiền khi bạn thấy nó đáng.
            </h2>
            <p className="landing-body mt-3 text-muted">
              Dùng thử miễn phí {freeInvoiceText} và {freeReconcileText}. Chỉ nâng cấp Pro khi công
              việc chốt sổ hàng tháng của bạn thực sự cần.
            </p>
          </div>
          <Link
            href="/pricing"
            className="landing-btn-text inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-surface px-5 text-ink transition-colors hover:border-ledger hover:text-ledger"
          >
            <span>Xem bảng giá &amp; so sánh đầy đủ</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </RevealOnScroll>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Free */}
          <RevealOnScroll className="flex flex-col justify-between rounded-[14px] border border-line bg-surface p-7 shadow-[0_1px_2px_rgb(20_33_28/0.05)]">
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="landing-h3 text-ink">{free.name}</h3>
                <span className="font-landing-mono text-[28px] font-semibold text-ink tabular-nums">
                  0đ
                </span>
              </div>
              <p className="landing-small text-muted">
                Đủ để kiểm thử thực tế với hoá đơn PDF và bảng kê Excel của bạn.
              </p>
              <ul className="space-y-2.5 pt-2 text-[14px] text-ink">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-ledger shrink-0" strokeWidth={2.2} />
                  <span>
                    {freeInvoiceText} &amp; {freeReconcileText} (trọn đời)
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-ledger shrink-0" strokeWidth={2.2} />
                  <span>Xem đủ mọi lỗi trên Dải đối chiếu, lịch sử {freeHistoryText}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-ledger shrink-0" strokeWidth={2.2} />
                  <span>Đồng bộ nhiều máy, xuất Excel &amp; sao lưu tự do</span>
                </li>
              </ul>
            </div>
            <div className="mt-6 pt-5 border-t border-line">
              <Link
                href="/sign-up"
                className="landing-btn-text flex h-11 w-full items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-paper text-ink transition-colors hover:border-ink"
              >
                <span>Đăng ký miễn phí</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
            </div>
          </RevealOnScroll>

          {/* Pro */}
          <RevealOnScroll
            delay={0.08}
            className="flex flex-col justify-between rounded-[14px] border border-ink bg-ink p-7 text-paper shadow-[0_20px_40px_-20px_rgb(20_33_28/0.35)]"
          >
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <h3 className="landing-h3 text-[#FFFDF8]">{runtimeConfig.plans.pro.name}</h3>
                  {yearlySavings > 0 && (
                    <span className="font-landing-mono text-[11px] uppercase tracking-[0.1em] text-lime">
                      Tiết kiệm {formatNumber(yearlySavings)}đ khi chọn gói năm
                    </span>
                  )}
                </div>
                <div className="text-right">
                  {monthPromo && monthFinal < monthList && (
                    <span className="block font-landing-mono text-[13px] text-paper/55 line-through tabular-nums">
                      {formatNumber(monthList)}đ
                    </span>
                  )}
                  <span className="font-landing-mono text-[28px] font-semibold text-[#FFFDF8] tabular-nums">
                    {formatNumber(monthFinal)}đ
                  </span>
                  <span className="block font-landing-mono text-[11px] text-paper/70">
                    /tháng · {formatNumber(yearFinal)}đ/năm
                  </span>
                </div>
              </div>
              {monthPromo && (
                <p className="text-[12px] text-lime/90 font-mono">
                  Ưu đãi “{monthPromo.name}” đến {formatDateDisplay(monthPromo.endsAt.slice(0, 10))}
                  {monthPromo.remainingUses !== null
                    ? ` · còn ${monthPromo.remainingUses} lượt`
                    : ''}
                </p>
              )}
              <p className="landing-small text-paper/80">
                Dành cho nhân viên kinh doanh và kế toán chốt sổ hàng tháng — không tự gia hạn.
              </p>
              <ul className="space-y-2.5 pt-2 text-[14px] text-[#FFFDF8]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-lime shrink-0" strokeWidth={2.3} />
                  <span>
                    {formatLimitLabel(runtimeConfig.plans.pro.invoiceLimit, 'hoá đơn')} &amp;{' '}
                    {formatLimitLabel(runtimeConfig.plans.pro.reconcileLimit, 'lượt đối chiếu')}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-lime shrink-0" strokeWidth={2.3} />
                  <span>Mở đủ Dải đối chiếu, Dạng bảng &amp; Sheet Excel gốc</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-lime shrink-0" strokeWidth={2.3} />
                  <span>Tìm hoá đơn thiếu ở sheet khác &amp; toàn bộ lịch sử</span>
                </li>
              </ul>
            </div>
            <div className="mt-6 pt-5 border-t border-white/15">
              <Link
                href="/pricing"
                className="landing-btn-text flex h-11 w-full items-center justify-center gap-2 rounded-[8px] bg-lime text-[#14211C] transition-colors hover:bg-[#d5f784]"
              >
                <span>Xem chi tiết gói Pro</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
            </div>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
