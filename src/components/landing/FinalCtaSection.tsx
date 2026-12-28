'use client';

import { useRef, type MouseEvent } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  motion,
  useInView,
  useMotionValue,
  useSpring,
} from 'motion/react';
import { FINAL_CTA_CONTENT } from '@/lib/landing-content';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';

const MAX_MAGNET_PX = 6;

export function FinalCtaSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const buttonWrapRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useSafeReducedMotion();
  const inView = useInView(sectionRef, { once: true, amount: 0.45 });

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const springX = useSpring(rawX, { stiffness: 320, damping: 24 });
  const springY = useSpring(rawY, { stiffness: 320, damping: 24 });

  const handlePointerMove = (event: MouseEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || !buttonWrapRef.current) return;
    // Chỉ áp dụng hiệu ứng hút chuột trên thiết bị có con trỏ tinh (desktop)
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }

    const rect = buttonWrapRef.current.getBoundingClientRect();
    const relX = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);

    const clampedX = Math.max(-1, Math.min(1, relX)) * MAX_MAGNET_PX;
    const clampedY = Math.max(-1, Math.min(1, relY)) * MAX_MAGNET_PX;

    rawX.set(clampedX);
    rawY.set(clampedY);
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <section
      aria-labelledby="final-cta-heading"
      className="landing-section-space bg-paper"
    >
      <div className="landing-container">
        <div
          ref={sectionRef}
          data-surface="dark"
          className="relative overflow-hidden rounded-[24px] bg-ledger px-6 py-12 text-surface sm:px-12 sm:py-16 lg:px-16 lg:py-20"
        >
          {/* Đường kẻ ngang mảnh kiểu trang sổ trong khối CTA */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(255,253,248,0.4) 31px, rgba(255,253,248,0.4) 32px)',
            }}
          />

          {/* Con dấu "ĐÃ KHỚP" đóng xuống khi người xem cuộn tới CTA cuối */}
          <motion.div
            aria-hidden="true"
            initial={
              shouldReduceMotion
                ? { opacity: 0.92, scale: 1, rotate: -8 }
                : { opacity: 0, scale: 1.75, rotate: -18 }
            }
            animate={
              inView || shouldReduceMotion
                ? { opacity: 0.92, scale: 1, rotate: -8 }
                : { opacity: 0, scale: 1.75, rotate: -18 }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 420, damping: 22, delay: 0.15 }
            }
            className="pointer-events-none absolute right-6 top-6 hidden select-none sm:block lg:right-14 lg:top-12"
          >
            <div className="rounded-[8px] border-2 border-lime/85 px-3.5 py-2">
              <div className="rounded-[4px] border border-dashed border-lime/65 px-3 py-1 text-center">
                <span className="block font-landing-mono text-xs font-medium uppercase tracking-[0.18em] text-lime sm:text-sm">
                  {FINAL_CTA_CONTENT.stampText}
                </span>
              </div>
            </div>
          </motion.div>

          <div className="relative z-10 max-w-[56ch]">
            <div className="inline-flex items-center gap-2.5">
              <span aria-hidden="true" className="h-[2px] w-6 bg-lime" />
              <p className="landing-eyebrow text-lime">
                {FINAL_CTA_CONTENT.eyebrow}
              </p>
            </div>

            <h2
              id="final-cta-heading"
              className="landing-h2 mt-5 text-surface"
            >
              {FINAL_CTA_CONTENT.title}
            </h2>

            {/* Nút nền lime chữ ink, hiệu ứng hút chuột tối đa 6px trên desktop */}
            <div
              ref={buttonWrapRef}
              onMouseMove={handlePointerMove}
              onMouseLeave={handlePointerLeave}
              className="mt-8 inline-block p-2 -m-2"
            >
              <motion.div
                style={
                  shouldReduceMotion
                    ? undefined
                    : { x: springX, y: springY }
                }
              >
                <Link
                  href={FINAL_CTA_CONTENT.buttonHref}
                  className="landing-btn-text inline-flex h-12 min-h-[48px] items-center justify-center gap-2.5 rounded-[8px] bg-lime px-6 text-ink transition-opacity duration-150 hover:opacity-92"
                >
                  <span>{FINAL_CTA_CONTENT.buttonLabel}</span>
                  <ArrowRight className="h-4.5 w-4.5" strokeWidth={2.2} aria-hidden="true" />
                </Link>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
