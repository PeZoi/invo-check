'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface AppliedStampProps {
  stampKey: number;
  label?: string;
  onDone?: () => void;
}

/**
 * Con dấu "ĐÃ ÁP DỤNG" đóng xuống scale 1.4 -> 1 trong 300ms sau khi admin lưu xong.
 * Tôn trọng prefers-reduced-motion.
 */
export function AppliedStamp({
  stampKey,
  label = 'ĐÃ ÁP DỤNG',
  onDone,
}: AppliedStampProps) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (stampKey <= 0) return;
    const timer = setTimeout(() => {
      onDone?.();
    }, 2200);
    return () => clearTimeout(timer);
  }, [stampKey, onDone]);

  return (
    <AnimatePresence>
      {stampKey > 0 && (
        <motion.div
          key={stampKey}
          role="status"
          aria-live="polite"
          initial={
            prefersReduced
              ? { opacity: 1, scale: 1, rotate: -4 }
              : { opacity: 0, scale: 1.4, rotate: -8 }
          }
          animate={{ opacity: 1, scale: 1, rotate: -4 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0 : 0.3, ease: LEDGER_EASE }}
          className="fixed top-6 right-6 z-[95] pointer-events-none"
        >
          <div className="inline-flex items-center gap-2 rounded-[10px] border-2 border-ledger bg-surface/95 px-4 py-2 font-mono text-[14px] font-bold tracking-[0.14em] text-ledger uppercase shadow-[0_14px_32px_-8px_rgb(15_92_69/0.35)]">
            <Check className="w-4 h-4" strokeWidth={2.6} />
            <span>{label}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
