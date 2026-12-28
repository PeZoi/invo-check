'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { LEDGER_EASE } from '@/lib/landing-content';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';

interface RevealOnScrollProps {
  children: ReactNode;
  delay?: number;
  className?: string;
}

/**
 * Xuất hiện khi cuộn chuẩn của trang: 600ms, y: 24 -> 0, opacity: 0 -> 1, chỉ chạy một lần.
 */
export function RevealOnScroll({
  children,
  delay = 0,
  className,
}: RevealOnScrollProps) {
  const shouldReduceMotion = useSafeReducedMotion();

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: 0.6, delay, ease: LEDGER_EASE }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}
