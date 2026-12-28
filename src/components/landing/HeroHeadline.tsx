'use client';

import { motion } from 'motion/react';
import { HERO_CONTENT, LEDGER_EASE } from '@/lib/landing-content';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';

const LEAD_WORDS = HERO_CONTENT.headlineLead.split(' ');
const EMPHASIS_WORDS = HERO_CONTENT.headlineEmphasis.split(' ');

interface HeroHeadlineProps {
  id?: string;
}

export function HeroHeadline({ id }: HeroHeadlineProps) {
  const shouldReduceMotion = useSafeReducedMotion();

  return (
    <h1 id={id} className="landing-display text-ink">
      {/* Dòng 1: Cuối tháng, */}
      <span className="block">
        {LEAD_WORDS.map((word, index) => (
          <span
            key={`lead-${word}-${index}`}
            className="mr-[0.2em] inline-block overflow-hidden align-bottom py-[0.12em] -my-[0.12em] last:mr-0"
          >
            <motion.span
              className="inline-block"
              initial={shouldReduceMotion ? false : { y: '105%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.62,
                      delay: 0.06 + index * 0.08,
                      ease: LEDGER_EASE,
                    }
              }
            >
              {word}
            </motion.span>
          </span>
        ))}
      </span>

      {/* Dòng 2: khớp từng đồng. (Fraunces italic + gạch chân vẽ tay, luôn gọn 1 dòng từ 360px trở lên) */}
      <span className="relative inline-block whitespace-nowrap italic font-medium tracking-[-0.028em] text-ink text-[0.9em] sm:text-[0.94em] lg:text-[0.86em] xl:text-[0.87em]">
        {EMPHASIS_WORDS.map((word, index) => (
          <span
            key={`emph-${word}-${index}`}
            className="mr-[0.16em] inline-block overflow-hidden align-bottom py-[0.12em] -my-[0.12em] last:mr-0"
          >
            <motion.span
              className="inline-block pr-[0.03em]"
              initial={shouldReduceMotion ? false : { y: '105%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.62,
                      delay: 0.24 + index * 0.09,
                      ease: LEDGER_EASE,
                    }
              }
            >
              {word}
            </motion.span>
          </span>
        ))}

        {/* Nét gạch chân vẽ tay dưới "khớp từng đồng." */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 16"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute -bottom-[0.08em] left-0 h-[0.2em] w-full overflow-hidden"
        >
          <motion.path
            d="M2 11.5C78 5 184 4.2 275 7.4C310 8.6 338 9 358 7.6"
            stroke="#0F5C45"
            strokeWidth="3.2"
            strokeLinecap="butt"
            initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.65, delay: 0.56, ease: LEDGER_EASE }
            }
          />
        </svg>
      </span>
    </h1>
  );
}
