'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Lock, LogIn, X } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { formatLimitLabel } from '@/lib/config/types';
import { Button } from '@/components/ui/Button';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Tờ đăng nhập trượt lên trong 280ms khi khách bấm bất kỳ nút chức năng nào
 * ở chế độ xem trước, ghi rõ việc đang làm dở và quay lại đúng chỗ sau khi đăng nhập (mục 13).
 */
export function GuestActionSheet() {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
  const { guestPrompt, closeGuestPrompt, runtimeConfig } = useAppData();
  const freeSummary = `${formatLimitLabel(runtimeConfig.plans.free.invoiceLimit, 'hoá đơn')} và ${formatLimitLabel(runtimeConfig.plans.free.reconcileLimit, 'lượt đối chiếu')}`;

  useEffect(() => {
    if (!guestPrompt.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeGuestPrompt();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guestPrompt.open, closeGuestPrompt]);

  const nextEncoded = encodeURIComponent(pathname || '/app');

  return (
    <AnimatePresence>
      {guestPrompt.open && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-sheet-title"
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: LEDGER_EASE }}
            onClick={closeGuestPrompt}
            className="absolute inset-0 bg-[#0B120F]/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.28, ease: LEDGER_EASE }}
            className="relative z-10 w-full sm:max-w-[460px] rounded-t-[16px] sm:rounded-[16px] border border-line-strong bg-surface p-6 shadow-[0_24px_56px_-12px_rgb(20_33_28/0.35)] space-y-5"
          >
            <button
              type="button"
              onClick={closeGuestPrompt}
              aria-label="Đóng thông báo đăng nhập"
              className="absolute right-4 top-4 p-1.5 rounded-[8px] text-muted hover:text-ink hover:bg-paper cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2 pr-8">
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-ledger font-semibold">
                <Lock className="w-3.5 h-3.5" strokeWidth={2.1} />
                <span>CẦN ĐĂNG NHẬP ĐỂ TIẾP TỤC</span>
              </div>
              <h2 id="guest-sheet-title" className="text-[20px] font-semibold text-ink">
                {guestPrompt.actionLabel}
              </h2>
              <p className="text-[14px] text-muted leading-relaxed">
                Bạn đang xem bản minh hoạ của InvoCheck. Đăng nhập hoặc tạo tài khoản miễn
                phí để thực hiện thao tác này — hệ thống sẽ đưa bạn quay lại đúng trang đang
                làm dở.
              </p>
            </div>

            <div className="rounded-[10px] border border-line bg-paper p-3.5 text-[13px] text-muted">
              <strong className="text-ink">Gói Free miễn phí:</strong> {freeSummary} trọn đời.
              Chỉ cần username &amp; mật khẩu, email không bắt buộc.
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Link
                href={`/sign-up?next=${nextEncoded}`}
                onClick={closeGuestPrompt}
                className="flex-1"
              >
                <Button variant="primary" size="md" className="w-full">
                  <span>Đăng ký miễn phí</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={2} />
                </Button>
              </Link>
              <Link
                href={`/sign-in?next=${nextEncoded}`}
                onClick={closeGuestPrompt}
                className="flex-1"
              >
                <Button variant="secondary" size="md" className="w-full">
                  <LogIn className="w-4 h-4" strokeWidth={1.85} />
                  <span>Đăng nhập</span>
                </Button>
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
