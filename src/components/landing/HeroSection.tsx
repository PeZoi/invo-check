import Link from 'next/link';
import { ArrowRight, Eye, PlayCircle, Sparkles } from 'lucide-react';
import { HERO_CONTENT } from '@/lib/landing-content';
import { formatLimitLabel, type PublicRuntimeConfig } from '@/lib/config/types';
import { HeroHeadline } from '@/components/landing/HeroHeadline';
import { HeroReconciliationStage } from '@/components/landing/HeroReconciliationStage';

export function HeroSection({
  runtimeConfig,
}: {
  runtimeConfig?: PublicRuntimeConfig;
}) {
  const storageNote = runtimeConfig
    ? `${formatLimitLabel(runtimeConfig.plans.free.invoiceLimit, 'hoá đơn')} và ${formatLimitLabel(runtimeConfig.plans.free.reconcileLimit, 'lượt đối chiếu')} miễn phí. Không cần thẻ, email không bắt buộc.`
    : HERO_CONTENT.storageNote;
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-line pb-16 pt-12 sm:pb-20 sm:pt-16 lg:pb-24 lg:pt-20"
    >
      {/* Nền kẻ ngang sổ kế toán mỗi 32px, opacity 0.35, mờ dần bằng mask */}
      <div
        aria-hidden="true"
        className="ledger-ruled-bg pointer-events-none absolute inset-0 z-0"
      />

      <div className="landing-container relative z-10">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-6">
          {/* Cột trái (6/12 trên desktop, ở trên cùng trên mobile) */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-[2px] w-6 bg-ledger"
              />
              <p className="landing-eyebrow text-ledger">
                {HERO_CONTENT.eyebrow}
              </p>
            </div>

            <div className="mt-5">
              <HeroHeadline id="hero-heading" />
            </div>

            <p className="landing-lead mt-6 max-w-[46ch] text-muted">
              {HERO_CONTENT.lead}
            </p>

            {/* Nhóm nút hành động chính / phụ */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href={HERO_CONTENT.primaryCta.href}
                className="landing-btn-text inline-flex h-12 min-h-[48px] items-center justify-center gap-2.5 rounded-[8px] bg-ledger px-6 text-surface transition-colors duration-150 hover:bg-[#0B4936]"
              >
                <Eye className="h-4.5 w-4.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>{HERO_CONTENT.primaryCta.label}</span>
              </Link>

              <Link
                href={HERO_CONTENT.secondaryCta.href}
                className="landing-btn-text inline-flex h-12 min-h-[48px] items-center justify-center gap-2 rounded-[8px] border border-line bg-surface px-6 text-ink transition-colors duration-150 hover:border-ledger hover:text-ledger"
              >
                <span>{HERO_CONTENT.secondaryCta.label}</span>
                <ArrowRight className="h-4.5 w-4.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>

            {/* Dòng lưu ý nhỏ + lối tắt xem nhanh video 34s */}
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
              <p className="landing-small inline-flex items-center gap-2 text-muted">
                <Sparkles className="h-4 w-4 shrink-0 text-ledger" strokeWidth={1.85} aria-hidden="true" />
                <span>{storageNote}</span>
              </p>
              <a
                href="#video-gioi-thieu"
                className="landing-small inline-flex items-center gap-1.5 font-semibold text-ledger hover:underline"
              >
                <PlayCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>Xem video giới thiệu (34s)</span>
              </a>
            </div>
          </div>

          {/* Cột phải (6/12 trên desktop, bên dưới trên mobile): Minh hoạ đối chiếu dựng bằng HTML */}
          <div className="lg:col-span-6">
            <HeroReconciliationStage />
          </div>
        </div>
      </div>
    </section>
  );
}
