'use client';

import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, RotateCcw, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface UnsavedChangesBarProps {
  visible: boolean;
  changeCount?: number;
  onDiscard: () => void;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
}

/**
 * Thanh "Có thay đổi chưa lưu" trượt lên từ đáy màn hình khi form cấu hình bị thay đổi.
 */
export function UnsavedChangesBar({
  visible,
  changeCount,
  onDiscard,
  onSave,
  saving = false,
  saveLabel = 'Xem lại & Áp dụng',
}: UnsavedChangesBarProps) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="region"
          aria-label="Thay đổi chưa lưu"
          initial={prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
          transition={{ duration: prefersReduced ? 0 : 0.24, ease: LEDGER_EASE }}
          className="fixed bottom-4 left-4 right-4 lg:left-[264px] lg:right-8 z-40"
        >
          <div className="max-w-[960px] mx-auto rounded-[12px] border border-white/15 bg-sidebar-bg text-sidebar-fg px-4 py-3 shadow-[0_18px_40px_-10px_rgb(12_19_16/0.45)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[13px]">
              <AlertCircle className="w-4 h-4 text-lime shrink-0" strokeWidth={2} />
              <span className="font-medium">
                Có thay đổi chưa lưu
                {changeCount && changeCount > 0 ? ` (${changeCount} mục)` : ''}.
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onDiscard}
                className="h-9 px-3 rounded-[8px] border border-white/18 bg-white/8 hover:bg-white/15 text-[13px] font-medium text-sidebar-fg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Huỷ thay đổi
              </button>
              <Button
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={onSave}
                className="!bg-lime !border-lime !text-[#14211C] hover:!bg-[#d6f887]"
              >
                <Save className="w-3.5 h-3.5" />
                {saveLabel}
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
