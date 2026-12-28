'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-[560px]',
  children,
  footer,
}: DrawerProps) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Nền tối dần 280ms mở / 200ms đóng */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReduced ? 0 : 0.24,
              ease: LEDGER_EASE,
            }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-[#0B120F]/50 backdrop-blur-[2px]"
          />

          {/* Ngăn chi tiết trượt từ phải: 280ms mở, 200ms đóng */}
          <motion.div
            initial={prefersReduced ? { opacity: 1, x: 0 } : { x: '100%' }}
            animate={{ x: 0, opacity: 1 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { x: '100%', transition: { duration: 0.2, ease: LEDGER_EASE } }
            }
            transition={{
              duration: prefersReduced ? 0 : 0.28,
              ease: LEDGER_EASE,
            }}
            className={cn(
              'relative z-10 w-full bg-surface border-l border-line-strong shadow-[-12px_0_36px_rgb(20_33_28/0.16)] h-full flex flex-col',
              widthClass
            )}
          >
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line shrink-0">
              <div className="min-w-0">
                <h3 className="app-card-title">{title}</h3>
                {subtitle && <p className="app-subtext mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng ngăn chi tiết"
                className="p-2 rounded-[8px] text-muted hover:text-ink hover:bg-paper transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.85} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">{children}</div>

            {footer && (
              <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-line bg-paper shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
