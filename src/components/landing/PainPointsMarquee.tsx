import { PAIN_POINTS } from '@/lib/landing-content';
import { ReceiptEdgeDivider } from '@/components/landing/ReceiptEdgeDivider';

export function PainPointsMarquee() {
  return (
    <section aria-label="Những vấn đề thường gặp khi chốt sổ cuối tháng">
      <ReceiptEdgeDivider topColor="paper" bottomColor="ink" />

      <div
        data-surface="dark"
        className="landing-marquee-group relative overflow-hidden bg-ink py-6 text-paper sm:py-7"
      >
        {/* Phiên bản tĩnh cho người dùng bật prefers-reduced-motion */}
        <ul className="landing-container hidden flex-wrap items-center justify-center gap-x-5 gap-y-2 motion-reduce:flex">
          {PAIN_POINTS.map((item, idx) => (
            <li
              key={item.text}
              className="inline-flex items-center gap-5 font-display text-lg font-medium tracking-[-0.01em] text-paper sm:text-xl"
            >
              <span>{item.text}</span>
              {idx < PAIN_POINTS.length - 1 && (
                <span aria-hidden="true" className="font-landing-mono text-base text-lime">
                  ✕
                </span>
              )}
            </li>
          ))}
        </ul>

        {/* Marquee chậm 40s/vòng, dừng khi hover (ẩn khi bật reduced motion) */}
        <div className="motion-reduce:hidden">
          <div className="landing-marquee-track">
            {/* Bản gốc đọc được bằng screen reader */}
            <ul className="flex shrink-0 items-center">
              {PAIN_POINTS.map((item) => (
                <li
                  key={`a-${item.text}`}
                  className="inline-flex items-center gap-8 pr-8 font-display text-xl font-medium tracking-[-0.01em] text-paper sm:gap-10 sm:pr-10 sm:text-2xl"
                >
                  <span className="whitespace-nowrap">{item.text}</span>
                  <span
                    aria-hidden="true"
                    className="font-landing-mono text-base font-medium text-lime"
                  >
                    ✕
                  </span>
                </li>
              ))}
            </ul>

            {/* Bản lặp thứ 2 cho vòng chạy liền mạch */}
            <ul aria-hidden="true" className="flex shrink-0 items-center">
              {PAIN_POINTS.map((item) => (
                <li
                  key={`b-${item.text}`}
                  className="inline-flex items-center gap-8 pr-8 font-display text-xl font-medium tracking-[-0.01em] text-paper sm:gap-10 sm:pr-10 sm:text-2xl"
                >
                  <span className="whitespace-nowrap">{item.text}</span>
                  <span className="font-landing-mono text-base font-medium text-lime">
                    ✕
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <ReceiptEdgeDivider topColor="ink" bottomColor="paper" />
    </section>
  );
}
