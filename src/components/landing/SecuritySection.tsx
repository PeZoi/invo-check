import Link from 'next/link';
import { ArrowRight, Download, FileX2, ShieldCheck, UserCheck } from 'lucide-react';
import { SECURITY_CONTENT } from '@/lib/landing-content';
import { ReceiptEdgeDivider } from '@/components/landing/ReceiptEdgeDivider';
import { RevealOnScroll } from '@/components/landing/RevealOnScroll';

const POINT_ICONS = [UserCheck, ShieldCheck, FileX2, Download] as const;

export function SecuritySection() {
  return (
    <section
      id="bao-mat"
      aria-labelledby="security-heading"
      className="scroll-mt-16 md:scroll-mt-[72px]"
    >
      <ReceiptEdgeDivider topColor="paper" bottomColor="ink" />

      <div
        data-surface="dark"
        className="landing-section-space relative bg-ink text-paper"
      >
        <div className="landing-container">
          <RevealOnScroll className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-[62ch]">
              <div className="inline-flex items-center gap-2.5">
                <span aria-hidden="true" className="h-[2px] w-6 bg-lime" />
                <p className="landing-eyebrow text-lime">
                  {SECURITY_CONTENT.eyebrow}
                </p>
              </div>
              <h2 id="security-heading" className="landing-h2 mt-4 text-paper">
                {SECURITY_CONTENT.title}
              </h2>
            </div>

            <Link
              href="/security"
              className="landing-btn-text inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[8px] border border-white/20 bg-white/[0.06] px-5 text-paper transition-colors hover:border-lime hover:text-lime"
            >
              <span>Xem trang Bảo mật</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </RevealOnScroll>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {SECURITY_CONTENT.points.map((point, index) => {
              const Icon = POINT_ICONS[index % POINT_ICONS.length];

              return (
                <RevealOnScroll
                  key={point.title}
                  delay={index * 0.08}
                  className="flex flex-col justify-between rounded-[16px] border border-white/14 bg-white/[0.03] p-6"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/15 bg-white/[0.06] text-lime">
                        <Icon className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
                      </div>
                      <span className="font-landing-mono text-xs text-paper/75 tabular-nums">
                        0{index + 1}
                      </span>
                    </div>

                    <h3 className="landing-h3 mt-6 text-paper">{point.title}</h3>
                    <p className="landing-small mt-3 text-paper/80 leading-relaxed">
                      {point.description}
                    </p>
                  </div>
                </RevealOnScroll>
              );
            })}
          </div>
        </div>
      </div>

      <ReceiptEdgeDivider topColor="ink" bottomColor="paper" />
    </section>
  );
}
