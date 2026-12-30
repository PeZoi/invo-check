'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { RotateCcw } from 'lucide-react';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface ShowcaseRow {
  id: string;
  invoiceNo: string;
  buyer: string;
  pdfAmount: string;
  excelOwner: string;
  excelAmount: string | null;
  status: 'matched' | 'amount_mismatch' | 'wrong_owner' | 'missing_in_excel';
  badge: string;
  diffNote?: string;
}

const SHOWCASE_ROWS: ShowcaseRow[] = [
  {
    id: 'r1',
    invoiceNo: '00009395',
    buyer: 'Cty Minh Phát',
    pdfAmount: '12.500.000đ',
    excelOwner: 'An',
    excelAmount: '12.500.000đ',
    status: 'matched',
    badge: 'Khớp',
  },
  {
    id: 'r2',
    invoiceNo: '00009396',
    buyer: 'Cty Hưng Thịnh',
    pdfAmount: '8.420.000đ',
    excelOwner: 'An',
    excelAmount: '8.240.000đ',
    status: 'amount_mismatch',
    badge: 'Lệch -180.000đ',
    diffNote: '-180k',
  },
  {
    id: 'r3',
    invoiceNo: '00009397',
    buyer: 'Cty Phương Nam',
    pdfAmount: '5.180.000đ',
    excelOwner: 'Lan (sai KD)',
    excelAmount: '5.180.000đ',
    status: 'wrong_owner',
    badge: 'Nhầm người',
  },
  {
    id: 'r4',
    invoiceNo: '00009398',
    buyer: 'Cty Toàn Cầu',
    pdfAmount: '3.750.000đ',
    excelOwner: '',
    excelAmount: null,
    status: 'missing_in_excel',
    badge: 'Thiếu trên Excel',
  },
];

function AuthReconciliationShowcase() {
  const prefersReduced = useReducedMotion();
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (prefersReduced) return;
    const timer = setInterval(() => {
      setCycle((c) => c + 1);
    }, 6500);
    return () => clearInterval(timer);
  }, [prefersReduced]);

  return (
    <div className="rounded-[12px] border border-line bg-surface p-4 shadow-[0_1px_2px_rgb(20_33_28/0.06),0_20px_40px_-24px_rgb(20_33_28/0.16)]">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-line">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Dải đối chiếu · Tháng 12/2026
          </p>
          <p className="text-[13px] font-semibold text-ink mt-0.5">
            Hoá đơn PDF ↔ Bảng kê Excel kế toán
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCycle((c) => c + 1)}
          aria-label="Chạy lại hiệu ứng dải đối chiếu"
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[8px] border border-line bg-paper text-[11px] font-medium text-muted hover:text-ink hover:border-line-strong transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" strokeWidth={1.85} />
          <span>Soát lại</span>
        </button>
      </div>

      <div className="mt-3 space-y-2" key={cycle}>
        {SHOWCASE_ROWS.map((row, idx) => {
          const isMatched = row.status === 'matched';
          const isDiff = row.status === 'amount_mismatch';
          const isWrongOwner = row.status === 'wrong_owner';
          const isMissing = row.status === 'missing_in_excel';

          const strokeColor = isMatched
            ? '#0F5C45'
            : isDiff
              ? '#8A5700'
              : '#B5341F';

          return (
            <div
              key={row.id}
              className="grid grid-cols-[minmax(0,1fr)_68px_minmax(0,1fr)] items-center gap-2"
            >
              {/* Đầu trái: Hoá đơn PDF */}
              <div className="rounded-[8px] border border-line bg-paper px-2.5 py-1.5 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-semibold text-ink">
                    #{row.invoiceNo}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-ink font-medium">
                    {row.pdfAmount}
                  </span>
                </div>
                <p className="text-[11px] text-muted truncate">{row.buyer}</p>
              </div>

              {/* Giữa: Sợi chỉ nối SVG vẽ từ trái sang phải (350ms, stagger 60ms) */}
              <div className="relative flex flex-col items-center justify-center">
                <svg
                  viewBox="0 0 68 20"
                  className="w-full h-5 overflow-visible"
                  aria-hidden="true"
                >
                  {isDiff ? (
                    <>
                      <motion.path
                        d="M2 10 L25 10"
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="2"
                        strokeLinecap="round"
                        initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { duration: 0.22, delay: idx * 0.06, ease: LEDGER_EASE }
                        }
                      />
                      <motion.path
                        d="M43 10 L66 10"
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="2"
                        strokeLinecap="round"
                        initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { duration: 0.22, delay: idx * 0.06 + 0.13, ease: LEDGER_EASE }
                        }
                      />
                    </>
                  ) : (
                    <motion.path
                      d="M2 10 L66 10"
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={isMatched ? undefined : '4 4'}
                      initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { duration: 0.35, delay: idx * 0.06, ease: LEDGER_EASE }
                      }
                    />
                  )}
                  <circle cx="2" cy="10" r="2.5" fill={strokeColor} />
                  {!isMissing && <circle cx="66" cy="10" r="2.5" fill={strokeColor} />}
                </svg>

                {isDiff && row.diffNote && (
                  <motion.span
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { duration: 0.2, delay: idx * 0.06 + 0.18, ease: LEDGER_EASE }
                    }
                    className="absolute -top-2 font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-soft text-amber border border-amber-border"
                  >
                    {row.diffNote}
                  </motion.span>
                )}

                {isWrongOwner && (
                  <motion.span
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { duration: 0.2, delay: idx * 0.06 + 0.2, ease: LEDGER_EASE }
                    }
                    className="absolute w-3.5 h-3.5 rounded-full bg-stamp-solid text-[#FFFDF8] text-[9px] font-bold flex items-center justify-center"
                    aria-hidden="true"
                  >
                    !
                  </motion.span>
                )}
              </div>

              {/* Đầu phải: Dòng Excel kế toán */}
              {isMissing ? (
                <div className="rounded-[8px] border border-dashed border-stamp/60 bg-stamp-soft/45 px-2.5 py-2 text-center">
                  <span className="text-[11px] font-medium text-stamp">
                    Chưa có trên Excel
                  </span>
                </div>
              ) : (
                <div
                  className={
                    isMatched
                      ? 'rounded-[8px] border border-ledger-border bg-ledger-soft/45 px-2.5 py-1.5 min-w-0'
                      : isDiff
                        ? 'rounded-[8px] border border-amber-border bg-amber-soft/50 px-2.5 py-1.5 min-w-0'
                        : 'rounded-[8px] border border-stamp-border bg-stamp-soft/45 px-2.5 py-1.5 min-w-0'
                  }
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-ink truncate">
                      KD: {row.excelOwner}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-ink font-medium shrink-0">
                      {row.excelAmount}
                    </span>
                  </div>
                  <p
                    className={
                      isMatched
                        ? 'text-[10px] font-medium text-ledger'
                        : isDiff
                          ? 'text-[10px] font-medium text-amber'
                          : 'text-[10px] font-medium text-stamp'
                    }
                  >
                    {row.badge}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 pt-2.5 border-t border-line flex items-center justify-between text-[11px] text-muted">
        <span>Đọc PDF trên trình duyệt · So khớp trên máy chủ</span>
        <span className="font-mono text-ledger font-medium">30 HĐ miễn phí</span>
      </div>
    </div>
  );
}

interface AuthSplitShellProps {
  eyebrow: string;
  headline: string;
  description: string;
  children: React.ReactNode;
}

export function AuthSplitShell({
  eyebrow,
  headline,
  description,
  children,
}: AuthSplitShellProps) {
  return (
    <div className="landing-root min-h-dvh lg:h-dvh lg:overflow-hidden bg-paper text-ink grid grid-cols-1 lg:grid-cols-[1.05fr_minmax(0,1fr)]">
      {/* Cột trái: Dải đối chiếu đang chạy (hiển thị trên desktop) */}
      <aside className="relative hidden lg:flex flex-col justify-between lg:px-10 lg:py-6 xl:px-12 xl:py-8 border-r border-line overflow-hidden">
        <div aria-hidden="true" className="ledger-ruled-bg pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-8 w-px bg-stamp/20"
        />

        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-ink hover:opacity-85 transition-opacity"
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect
                x="3.5"
                y="2.5"
                width="21"
                height="23"
                rx="4"
                fill="#FFFDF8"
                stroke="#14211C"
                strokeWidth="1.6"
              />
              <line x1="8" y1="8.5" x2="16.5" y2="8.5" stroke="#DCD8CC" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="8" y1="12.5" x2="14" y2="12.5" stroke="#DCD8CC" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="6.5" y1="3.5" x2="6.5" y2="24.5" stroke="#B5341F" strokeOpacity="0.35" strokeWidth="1" />
              <path
                d="M9.5 18.2L12.8 21.3L19.8 14.2"
                stroke="#0F5C45"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-display text-[20px] font-semibold tracking-[-0.02em]">
              InvoCheck
            </span>
          </Link>

          <div className="mt-5 max-w-[46ch]">
            <p className="landing-eyebrow text-ledger">{eyebrow}</p>
            <h1 className="font-display text-[28px] xl:text-[34px] leading-[1.15] font-semibold tracking-[-0.02em] text-ink mt-1.5">
              {headline}
            </h1>
            <p className="text-[14px] leading-[1.55] text-muted mt-2">
              {description}
            </p>
          </div>
        </div>

        <div className="relative z-10 my-4 max-w-[520px]">
          <AuthReconciliationShowcase />
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
          <span>Không cần thẻ tín dụng</span>
          <span aria-hidden="true">·</span>
          <span>Email không bắt buộc</span>
          <span aria-hidden="true">·</span>
          <span>Không lưu file PDF</span>
        </div>
      </aside>

      {/* Cột phải: Form đăng nhập / đăng ký / khôi phục */}
      <main className="flex flex-col justify-between bg-surface min-h-dvh lg:min-h-0 lg:h-dvh lg:overflow-y-auto px-5 py-5 sm:px-8 lg:px-10 xl:px-14 lg:py-6">
        <div className="flex items-center justify-between lg:justify-end shrink-0">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-ink lg:hidden"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect x="3.5" y="2.5" width="21" height="23" rx="4" fill="#FFFDF8" stroke="#14211C" strokeWidth="1.6" />
              <path d="M9.5 18.2L12.8 21.3L19.8 14.2" stroke="#0F5C45" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-display text-[19px] font-semibold">InvoCheck</span>
          </Link>

          <Link
            href="/app"
            className="text-[13px] font-medium text-muted hover:text-ledger transition-colors"
          >
            Xem thử ứng dụng →
          </Link>
        </div>

        <div className="w-full max-w-[440px] mx-auto my-4">{children}</div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line text-[12px] text-muted shrink-0">
          <span>© {new Date().getFullYear()} InvoCheck</span>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-ink transition-colors">
              Điều khoản
            </Link>
            <Link href="/privacy" className="hover:text-ink transition-colors">
              Chính sách dữ liệu
            </Link>
            <Link href="/support" className="hover:text-ink transition-colors">
              Hỗ trợ
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
