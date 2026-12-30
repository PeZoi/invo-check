'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { ArrowRight, CheckCircle2, LogIn, Scale } from 'lucide-react';
import { PREVIEW_RIBBON_ROWS } from '@/lib/preview/mock-data';
import { useAppData } from '@/context/AppDataContext';
import { formatLimitLabel } from '@/lib/config/types';
import { Button } from '@/components/ui/Button';

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const LENS_DIAMETER = 180;
const LENS_RADIUS = LENS_DIAMETER / 2;

interface GuestPreviewOverlayProps {
  /** Nếu truyền children thì phủ tờ giấy can lên children; mặc định hiển thị Dải đối chiếu mẫu 3 sợi liền + 1 sợi đứt */
  children?: React.ReactNode;
}

/**
 * Hiệu ứng "Tờ giấy can" & Kính lúp soát sổ 180px cho chế độ xem trước khách (mục 13):
 * - Phủ lớp mờ backdrop-filter: blur(7px), nền rgb(246 244 238 / .55) có hạt giấy nhẹ.
 * - Rê chuột hoặc chạm giữ (cảm ứng): vòng tròn đường kính 180px nhìn xuyên lớp mờ
 *   (CSS mask-image), viền ink 2px đi theo chuột bằng spring 350/30.
 * - Góc phải có con dấu "BẢN XEM TRƯỚC" xoay -8°, đóng xuống sau 600ms.
 * - Sau 3 giây, Dải đối chiếu chạy một lượt: 3 sợi liền, 1 sợi đứt lệch 180.000đ.
 * - Reduced motion: bỏ kính lúp và chuyển động, giữ lớp mờ và tờ phiếu.
 */
export function GuestPreviewOverlay({ children }: GuestPreviewOverlayProps) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
  const { runtimeConfig } = useAppData();
  const freeSummary = `${formatLimitLabel(runtimeConfig.plans.free.invoiceLimit, 'hoá đơn')} và ${formatLimitLabel(runtimeConfig.plans.free.reconcileLimit, 'lượt đối chiếu')}`;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [lensActive, setLensActive] = useState(false);
  const [ribbonRunCount, setRibbonRunCount] = useState(0);

  const rawX = useMotionValue(-300);
  const rawY = useMotionValue(-300);
  const smoothX = useSpring(rawX, { stiffness: 350, damping: 30 });
  const smoothY = useSpring(rawY, { stiffness: 350, damping: 30 });

  const [maskPos, setMaskPos] = useState<{ x: number; y: number }>({ x: -300, y: -300 });

  // Đồng bộ toạ độ spring vào CSS mask-image của lớp giấy can
  useEffect(() => {
    if (prefersReduced) return;
    const unsubX = smoothX.on('change', (x) =>
      setMaskPos((prev) => ({ ...prev, x }))
    );
    const unsubY = smoothY.on('change', (y) =>
      setMaskPos((prev) => ({ ...prev, y }))
    );
    return () => {
      unsubX();
      unsubY();
    };
  }, [smoothX, smoothY, prefersReduced]);

  // Sau 3 giây, Dải đối chiếu chạy một lượt: 3 sợi liền, 1 sợi đứt (mục 13)
  useEffect(() => {
    if (prefersReduced) return;
    const timer = setTimeout(() => {
      setRibbonRunCount(1);
    }, 3000);
    return () => clearTimeout(timer);
  }, [prefersReduced]);

  const updatePointer = (clientX: number, clientY: number) => {
    if (prefersReduced || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    rawX.set(clientX - rect.left);
    rawY.set(clientY - rect.top);
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType === 'touch') return;
    updatePointer(e.clientX, e.clientY);
    setLensActive(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    if (e.pointerType === 'touch' && !lensActive) return;
    updatePointer(e.clientX, e.clientY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType !== 'touch') return;
    updatePointer(e.clientX, e.clientY);
    setLensActive(true);
  };

  const handlePointerEnd = () => {
    setLensActive(false);
  };

  const nextEncoded = encodeURIComponent(pathname || '/app');
  const maskStyle: React.CSSProperties =
    !prefersReduced && lensActive
      ? {
          maskImage: `radial-gradient(circle ${LENS_RADIUS}px at ${maskPos.x}px ${maskPos.y}px, transparent 0, transparent ${LENS_RADIUS - 1}px, black ${LENS_RADIUS}px)`,
          WebkitMaskImage: `radial-gradient(circle ${LENS_RADIUS}px at ${maskPos.x}px ${maskPos.y}px, transparent 0, transparent ${LENS_RADIUS - 1}px, black ${LENS_RADIUS}px)`,
        }
      : {};

  return (
    <div
      ref={containerRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerEnd}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className="relative rounded-[12px] overflow-hidden border border-line bg-surface select-none"
    >
      {/* Tầng dưới: Dải đối chiếu mẫu (3 sợi liền, 1 sợi đứt lệch 180.000đ) + nội dung mẫu */}
      <div className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
              Dải đối chiếu minh hoạ · Kỳ 12/2026
            </p>
            <h3 className="text-[16px] font-semibold text-ink mt-0.5">
              4 hoá đơn mẫu — 3 khớp · 1 lệch 180.000đ
            </h3>
          </div>
          <span className="font-mono text-[12px] text-amber bg-amber-soft border border-amber-border px-2.5 py-1 rounded-[6px] font-semibold">
            Rê chuột hoặc chạm giữ để soi kính lúp
          </span>
        </div>

        <div className="space-y-3" key={ribbonRunCount}>
          {PREVIEW_RIBBON_ROWS.map((row, idx) => {
            const isMatched = row.status === 'matched';
            const strokeColor = isMatched ? '#0F5C45' : '#8A5700';

            return (
              <div
                key={row.id}
                className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1fr)] items-center gap-2.5"
              >
                {/* Trái: Hoá đơn PDF */}
                <div className="rounded-[10px] border border-line bg-paper px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-semibold text-ink">
                      #{row.invoiceNo}
                    </span>
                    <span className="font-mono text-[13px] font-semibold text-ink tabular-nums">
                      {row.pdfAmount}
                    </span>
                  </div>
                  <p className="text-[12px] text-muted truncate mt-0.5">{row.buyer}</p>
                </div>

                {/* Giữa: Sợi chỉ nối SVG (3 liền xanh, 1 đứt ghi -180.000đ) */}
                <div className="relative flex items-center justify-center h-8">
                  <svg viewBox="0 0 120 24" className="w-full h-6 overflow-visible" aria-hidden="true">
                    {isMatched ? (
                      <motion.path
                        d="M4 12 L116 12"
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { duration: 0.35, delay: idx * 0.06, ease: LEDGER_EASE }
                        }
                      />
                    ) : (
                      <>
                        <motion.path
                          d="M4 12 L40 12"
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeDasharray="5 4"
                          initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={
                            prefersReduced
                              ? { duration: 0 }
                              : { duration: 0.22, delay: idx * 0.06, ease: LEDGER_EASE }
                          }
                        />
                        <motion.path
                          d="M80 12 L116 12"
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeDasharray="5 4"
                          initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={
                            prefersReduced
                              ? { duration: 0 }
                              : { duration: 0.22, delay: idx * 0.06 + 0.14, ease: LEDGER_EASE }
                          }
                        />
                      </>
                    )}
                    <circle cx="4" cy="12" r="3" fill={strokeColor} />
                    <circle cx="116" cy="12" r="3" fill={strokeColor} />
                  </svg>
                  {row.diffLabel && (
                    <span className="absolute font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-amber-soft text-amber border border-amber-border shadow-xs">
                      {row.diffLabel}
                    </span>
                  )}
                </div>

                {/* Phải: Dòng Excel */}
                <div
                  className={
                    isMatched
                      ? 'rounded-[10px] border border-ledger-border bg-ledger-soft/45 px-3.5 py-3'
                      : 'rounded-[10px] border border-amber-border bg-amber-soft/55 px-3.5 py-3'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                      {isMatched ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-ledger" />
                      ) : (
                        <Scale className="w-3.5 h-3.5 text-amber" />
                      )}
                      KD: {row.excelOwner}
                    </span>
                    <span className="font-mono text-[13px] font-semibold text-ink tabular-nums">
                      {row.excelAmount}
                    </span>
                  </div>
                  <p
                    className={
                      isMatched
                        ? 'text-[12px] text-ledger font-medium mt-0.5'
                        : 'text-[12px] text-amber font-semibold mt-0.5'
                    }
                  >
                    {isMatched ? 'Khớp hoàn toàn' : 'Lệch -180.000đ so với PDF'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {children && <div className="pt-2 opacity-90">{children}</div>}
      </div>

      {/* Tầng phủ "Tờ giấy can" mờ với hạt giấy nhẹ & lỗ khoét kính lúp 180px */}
      <div
        aria-hidden="true"
        style={{
          backgroundColor: 'rgb(246 244 238 / 0.55)',
          backdropFilter: 'blur(7px)',
          WebkitBackdropFilter: 'blur(7px)',
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.06'/%3E%3C/svg%3E\")",
          ...maskStyle,
        }}
        className="pointer-events-none absolute inset-0 z-10"
      />

      {/* Viền kính lúp 180px màu ink 2px đi theo chuột bằng spring 350/30 */}
      {!prefersReduced && lensActive && (
        <motion.div
          aria-hidden="true"
          style={{
            x: smoothX,
            y: smoothY,
            width: LENS_DIAMETER,
            height: LENS_DIAMETER,
            marginLeft: -LENS_RADIUS,
            marginTop: -LENS_RADIUS,
          }}
          className="pointer-events-none absolute left-0 top-0 z-20 rounded-full border-2 border-ink shadow-[0_8px_28px_rgb(20_33_28/0.22)]"
        />
      )}

      {/* Con dấu "BẢN XEM TRƯỚC" góc phải xoay -8°, đóng xuống sau 600ms */}
      <motion.div
        aria-label="Bản xem trước"
        initial={
          prefersReduced
            ? { scale: 1, opacity: 1, rotate: -8 }
            : { scale: 1.45, opacity: 0, rotate: -14 }
        }
        animate={{ scale: 1, opacity: 1, rotate: -8 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { delay: 0.6, type: 'spring', stiffness: 400, damping: 24 }
        }
        className="pointer-events-none absolute right-5 top-5 z-20 rounded-[8px] border-2 border-stamp bg-surface/95 px-3 py-1 font-mono text-[12px] font-bold tracking-[0.14em] text-stamp uppercase shadow-sm"
      >
        BẢN XEM TRƯỚC
      </motion.div>

      {/* Tờ phiếu ở giữa lớp phủ */}
      <div className="absolute inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
        <div className="pointer-events-auto max-w-md w-full rounded-[16px] border border-line-strong bg-surface/96 p-6 text-center shadow-[0_20px_48px_-14px_rgb(20_33_28/0.28)] space-y-4">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-amber font-semibold">
              PHÁT HIỆN SAI LỆCH MẪU
            </p>
            <h3 className="text-[18px] font-semibold text-ink leading-snug">
              Có 1 hoá đơn lệch 180.000đ. Đăng nhập để soát sổ của bạn.
            </h3>
            <p className="text-[13px] text-muted">
              {freeSummary} miễn phí. Không cần thẻ, email không bắt buộc.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <Link href={`/sign-up?next=${nextEncoded}`} className="w-full sm:w-auto">
              <Button variant="primary" size="md" className="w-full">
                <span>Đăng ký miễn phí</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </Button>
            </Link>
            <Link href={`/sign-in?next=${nextEncoded}`} className="w-full sm:w-auto">
              <Button variant="secondary" size="md" className="w-full">
                <LogIn className="w-4 h-4" strokeWidth={1.85} />
                <span>Tôi đã có tài khoản</span>
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
