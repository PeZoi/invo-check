import Link from 'next/link';
import { FOOTER_CONTENT } from '@/lib/landing-content';

export function LandingFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-paper pt-12 sm:pt-16">
      <div className="landing-container relative z-10">
        <div className="flex flex-col gap-8 pb-10 sm:flex-row sm:items-start sm:justify-between sm:pb-14">
          {/* Logo & mô tả ngắn */}
          <div className="max-w-[36ch]">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2.5 text-ink"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect
                  x="3.5"
                  y="2.5"
                  width="21"
                  height="23"
                  rx="4"
                  fill="#FFFDF8"
                  stroke="#14211C"
                  strokeWidth="1.6"
                />
                <line
                  x1="8"
                  y1="8.5"
                  x2="16.5"
                  y2="8.5"
                  stroke="#DCD8CC"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M9.5 18.2L12.8 21.3L19.8 14.2"
                  stroke="#0F5C45"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                {FOOTER_CONTENT.brandName}
              </span>
            </Link>
            <p className="landing-small mt-2 text-muted">
              {FOOTER_CONTENT.tagline}
            </p>
            <p className="mt-3 text-[12px] leading-relaxed text-muted/85">
              Đơn vị vận hành: [TODO — Tên đơn vị / hộ kinh doanh] · Địa chỉ: [TODO] ·
              MST / Giấy ĐK: [TODO]. Thanh toán trực tuyến qua payOS (không tự gia hạn).
            </p>
          </div>

          {/* Liên kết tới các trang chính của ứng dụng */}
          <nav
            aria-label="Liên kết ứng dụng InvoCheck"
            className="flex flex-wrap items-center gap-x-6 gap-y-2"
          >
            {FOOTER_CONTENT.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-muted transition-colors duration-150 hover:text-ledger"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {/* Chữ "InvoCheck" cỡ rất lớn, mờ, bị cắt nửa ở đáy */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none overflow-hidden pt-2"
      >
        <div className="landing-container">
          <p className="-mb-[0.36em] text-center font-display text-[clamp(4.5rem,18vw,14rem)] font-semibold leading-[0.88] tracking-[-0.03em] text-ink/[0.06]">
            {FOOTER_CONTENT.brandName}
          </p>
        </div>
      </div>
    </footer>
  );
}
