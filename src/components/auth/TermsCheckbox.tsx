'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils/cn';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface TermsCheckboxProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  error?: string | null;
  shakeKey?: number;
}

/**
 * Checkbox cam kết bắt buộc khi đăng ký (mục 16):
 * - Không đánh sẵn.
 * - Link Điều khoản sử dụng & Chính sách dữ liệu mở tab mới không làm mất nội dung.
 * - Dấu tick tự vẽ trong 250ms; khi bấm gửi mà chưa tích thì rung ±6px trong 300ms.
 */
export function TermsCheckbox({
  checked,
  onChange,
  error,
  shakeKey = 0,
}: TermsCheckboxProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      key={shakeKey}
      animate={
        shakeKey > 0 && !prefersReduced
          ? { x: [0, -6, 6, -6, 6, 0] }
          : { x: 0 }
      }
      transition={{ duration: 0.3, ease: LEDGER_EASE }}
      className="space-y-1.5"
    >
      <div
        className={cn(
          'rounded-[10px] border p-3.5 transition-colors',
          error
            ? 'border-stamp bg-stamp-soft/40'
            : checked
              ? 'border-ledger-border bg-ledger-soft/35'
              : 'border-line bg-paper/70'
        )}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            id="signup-terms-checkbox"
            onClick={() => onChange(!checked)}
            className={cn(
              'mt-0.5 w-5 h-5 rounded-[6px] border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer',
              checked
                ? 'border-ledger-solid bg-ledger-solid text-[#FFFDF8]'
                : error
                  ? 'border-stamp bg-surface'
                  : 'border-line-strong bg-surface hover:border-ink'
            )}
          >
            {checked && (
              <svg
                width="13"
                height="13"
                viewBox="0 0 14 14"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M2.5 7.4L5.6 10.4L11.5 3.8"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { duration: 0.25, ease: LEDGER_EASE }
                  }
                />
              </svg>
            )}
          </button>

          <label
            htmlFor="signup-terms-checkbox"
            className="text-[13px] leading-[1.6] text-ink cursor-pointer select-none"
          >
            Tôi đã đọc và đồng ý với{' '}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-ledger underline underline-offset-2 hover:text-ledger-hover"
            >
              Điều khoản sử dụng
            </a>{' '}
            và{' '}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-ledger underline underline-offset-2 hover:text-ledger-hover"
            >
              Chính sách dữ liệu
            </a>
          </label>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-[13px] text-stamp font-medium">
          {error}
        </p>
      )}
    </motion.div>
  );
}
