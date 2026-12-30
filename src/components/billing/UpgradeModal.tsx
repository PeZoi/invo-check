'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Crown, Lock, X } from 'lucide-react';
import type { PlanSnapshot } from '@/lib/data/types';
import { useAppData } from '@/context/AppDataContext';
import { formatHistoryLabel } from '@/lib/config/types';
import { formatNumber } from '@/lib/utils/format';
import { Button } from '@/components/ui/Button';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export type UpgradeReason =
  | 'quota_invoices'
  | 'quota_reconciliations'
  | 'quota_device'
  | 'locked_table'
  | 'locked_excel'
  | 'locked_cross_sheet';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  reason: UpgradeReason;
  plan: PlanSnapshot;
}

export function UpgradeModal({ open, onClose, reason, plan }: UpgradeModalProps) {
  const prefersReduced = useReducedMotion();
  const { runtimeConfig } = useAppData();

  const invLimitText = plan.invoicesLimit ?? runtimeConfig.plans.free.invoiceLimit;
  const recLimitText = plan.reconciliationsLimit ?? runtimeConfig.plans.free.reconcileLimit;
  const maxPerDevice = runtimeConfig.settings.maxFreeAccountsPerDevice;
  const freeHistoryText = formatHistoryLabel(runtimeConfig.plans.free.historyMonths).toLowerCase();
  const monthPrice = runtimeConfig.prices.month;
  const yearPrice = runtimeConfig.prices.year;

  const reasonCopy: Record<
    UpgradeReason,
    { title: string; subtitle: string; badge: string }
  > = {
    quota_invoices: {
      badge: 'ĐÃ ĐẠT GIỚI HẠN HOÁ ĐƠN FREE',
      title: `Bạn đã dùng hết ${invLimitText ?? plan.invoicesUsed} lượt hoá đơn miễn phí`,
      subtitle:
        'Toàn bộ hoá đơn cũ của bạn vẫn được giữ nguyên, xem, xuất Excel và xoá bình thường. Nâng cấp Pro để thêm không giới hạn.',
    },
    quota_reconciliations: {
      badge: 'ĐÃ ĐẠT GIỚI HẠN ĐỐI CHIẾU FREE',
      title: `Bạn đã dùng hết ${recLimitText ?? plan.reconciliationsUsed} lượt đối chiếu miễn phí`,
      subtitle:
        'Bạn vẫn xem lại được các kết quả đã lưu và chạy lại tổ hợp file/sheet đã đối chiếu trước đó. Nâng cấp Pro để đối chiếu không giới hạn mỗi tháng.',
    },
    quota_device: {
      badge: 'HẾT SUẤT MIỄN PHÍ TRÊN THIẾT BỊ',
      title: `Thiết bị này đã dùng hết ${maxPerDevice} suất miễn phí`,
      subtitle:
        'Tài khoản của bạn vẫn sử dụng đầy đủ mọi tính năng ngay khi nâng cấp gói Pro, hoặc gửi ticket nếu bạn dùng máy tính chung ở văn phòng.',
    },
    locked_table: {
      badge: 'TÍNH NĂNG GÓI PRO',
      title: 'Mở khoá chế độ xem Dạng bảng',
      subtitle:
        'Gói Free vẫn xem được đầy đủ mọi lỗi trên Dải đối chiếu. Nâng cấp Pro để mở thêm Dạng bảng đối chiếu chi tiết và lọc nhanh nhiều cột.',
    },
    locked_excel: {
      badge: 'TÍNH NĂNG GÓI PRO',
      title: 'Mở khoá chế độ xem Sheet Excel gốc',
      subtitle:
        'Xem trực tiếp từng dòng của sheet kế toán tô màu theo trạng thái đối chiếu ngay trong InvoCheck để kiểm tra nhanh trước khi gửi kế toán.',
    },
    locked_cross_sheet: {
      badge: 'TÍNH NĂNG GÓI PRO',
      title: 'Mở khoá Tìm hoá đơn thiếu ở sheet khác',
      subtitle:
        'Tự động quét các sheet tháng khác trong cùng file Excel để biết ngay kế toán ghi trễ kỳ hay bỏ sót hoá đơn của bạn.',
    },
  };

  const proBenefits = [
    'Hoá đơn & lượt đối chiếu không giới hạn',
    'Mở đủ 3 chế độ xem: Dải đối chiếu, Dạng bảng và Sheet Excel gốc',
    'Tự động tìm hoá đơn thiếu ở các sheet tháng khác',
    `Xem toàn bộ lịch sử đối chiếu (không giới hạn ${freeHistoryText})`,
    'Sửa Số hoá đơn, Ký hiệu và MST người bán sau khi đã lưu',
  ];

  const copy = reasonCopy[reason];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upgrade-modal-title"
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: LEDGER_EASE }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0B120F]/60 backdrop-blur-[2px]"
          />

          <motion.div
            initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.28, ease: LEDGER_EASE }}
            className="relative z-10 w-full max-w-[500px] rounded-[16px] border border-line-strong bg-surface shadow-[0_24px_56px_-12px_rgb(20_33_28/0.35)] overflow-hidden"
          >
            <div className="bg-sidebar-bg text-sidebar-fg px-6 py-5 relative">
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại nâng cấp"
                className="absolute right-4 top-4 p-1.5 rounded-[8px] text-sidebar-fg/70 hover:text-sidebar-fg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-lime font-semibold">
                {reason.startsWith('locked_') ? (
                  <Lock className="w-3.5 h-3.5" strokeWidth={2.1} />
                ) : (
                  <Crown className="w-3.5 h-3.5" strokeWidth={2.1} />
                )}
                <span>{copy.badge}</span>
              </div>
              <h2
                id="upgrade-modal-title"
                className="text-[20px] leading-[1.3] font-semibold text-sidebar-fg mt-2 pr-8"
              >
                {copy.title}
              </h2>
              <p className="text-[13px] text-sidebar-fg/75 mt-1.5 leading-relaxed">
                {copy.subtitle}
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[10px] border border-line bg-paper p-3">
                  <div className="text-[12px] text-muted">Hoá đơn đã dùng</div>
                  <div className="font-mono text-[20px] font-semibold text-ink mt-0.5 tabular-nums">
                    {plan.invoicesUsed}
                    <span className="text-[13px] text-muted font-normal">
                      /{plan.invoicesLimit ?? '∞'}
                    </span>
                  </div>
                </div>
                <div className="rounded-[10px] border border-line bg-paper p-3">
                  <div className="text-[12px] text-muted">Đối chiếu đã dùng</div>
                  <div className="font-mono text-[20px] font-semibold text-ink mt-0.5 tabular-nums">
                    {plan.reconciliationsUsed}
                    <span className="text-[13px] text-muted font-normal">
                      /{plan.reconciliationsLimit ?? '∞'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-[13px] font-semibold text-ink">
                  Gói Pro ({formatNumber(monthPrice)}đ/tháng hoặc {formatNumber(yearPrice)}đ/năm) mở thêm:
                </div>
                <ul className="space-y-2">
                  {proBenefits.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-[13px] text-ink/90"
                    >
                      <span className="w-4 h-4 rounded-full bg-ledger-soft text-ledger flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3 h-3" strokeWidth={2.6} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-line">
                <Button variant="secondary" size="md" onClick={onClose}>
                  Để sau
                </Button>
                <Link href="/pricing" onClick={onClose}>
                  <Button variant="primary" size="md">
                    <Crown className="w-4 h-4" strokeWidth={1.9} />
                    Xem gói Pro
                  </Button>
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
