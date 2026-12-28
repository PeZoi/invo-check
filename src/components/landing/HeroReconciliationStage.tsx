'use client';

import { useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { motion, useInView } from 'motion/react';
import {
  HERO_CONTENT,
  LEDGER_EASE,
  SAMPLE_INVOICE_ROWS,
  type ReconciliationStatus,
} from '@/lib/landing-content';
import { StatusBadge } from '@/components/landing/StatusBadge';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';
import { cn } from '@/lib/utils/cn';

type StagePhase = 'intake' | 'scanning' | 'stamped';

const ROW_TINT: Record<ReconciliationStatus, string> = {
  matched: 'bg-transparent',
  amount_mismatch: 'bg-amber-soft/55',
  wrong_owner: 'bg-amber-soft/45',
  missing: 'bg-[#FBEAE7]/75',
};

export function HeroReconciliationStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(stageRef, { amount: 0.2 });
  const shouldReduceMotion = useSafeReducedMotion();

  const [isPaused, setIsPaused] = useState(false);
  const [cycle, setCycle] = useState(0);
  const [phase, setPhase] = useState<StagePhase>('intake');
  const [revealedRows, setRevealedRows] = useState<number>(0);
  const [stampImpactKey, setStampImpactKey] = useState(0);

  const isRunning = !shouldReduceMotion && !isPaused && isInView;

  useEffect(() => {
    if (shouldReduceMotion) {
      setPhase('stamped');
      setRevealedRows(SAMPLE_INVOICE_ROWS.length);
      return;
    }

    if (!isRunning) {
      return;
    }

    // Bắt đầu chu kỳ mới: 1. Tờ PDF & Excel trượt vào -> 2. Vạch quét 1.4s -> 3. Từng dòng đổi trạng thái cách 250ms -> 4. Đóng dấu đỏ + rung 2px -> 5. Giữ 4s rồi lặp
    setPhase('intake');
    setRevealedRows(0);

    const timers: ReturnType<typeof setTimeout>[] = [];

    // Bắt đầu quét sau khi hai tờ trượt vào (900ms)
    timers.push(
      setTimeout(() => {
        setPhase('scanning');
      }, 900)
    );

    // Từng dòng nhận trạng thái cách nhau 250ms trong khi vạch quét đi qua (1.4s)
    SAMPLE_INVOICE_ROWS.forEach((_, idx) => {
      timers.push(
        setTimeout(() => {
          setRevealedRows(idx + 1);
        }, 1220 + idx * 250)
      );
    });

    // Đóng con dấu đỏ sau khi vạch quét chạy xong 1.4s (900 + 1400 = 2300ms)
    timers.push(
      setTimeout(() => {
        setPhase('stamped');
        setStampImpactKey((prev) => prev + 1);
      }, 2400)
    );

    // Giữ trạng thái hoàn tất 4s rồi lặp lại chu kỳ mới
    timers.push(
      setTimeout(() => {
        setCycle((prev) => prev + 1);
      }, 6400)
    );

    return () => {
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, [cycle, isRunning, shouldReduceMotion]);

  const phaseStatusText =
    phase === 'intake'
      ? HERO_CONTENT.stage.phaseLabels.intake
      : phase === 'scanning'
        ? HERO_CONTENT.stage.phaseLabels.scanning
        : HERO_CONTENT.stage.phaseLabels.stamped;

  const handleTogglePause = () => {
    setIsPaused((prev) => !prev);
  };

  const handleReplay = () => {
    if (shouldReduceMotion) return;
    setIsPaused(false);
    setCycle((prev) => prev + 1);
  };

  return (
    <div ref={stageRef} className="relative w-full">
      {/* Khung chính của bảng đối chiếu (rung nhẹ 2px khi con dấu đóng xuống) */}
      <motion.div
        key={`shake-${stampImpactKey}`}
        animate={
          !shouldReduceMotion && phase === 'stamped' && stampImpactKey > 0
            ? {
                x: [0, -2, 2, -1.2, 0.8, 0],
                y: [0, 1.5, -1, 0.6, 0],
              }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.24, ease: LEDGER_EASE }}
        className="relative overflow-hidden rounded-[20px] border border-line bg-surface shadow-[var(--shadow-ledger)]"
      >
        {/* Thanh đầu khung sổ */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/75 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className={cn(
                'h-2 w-2 shrink-0 rounded-full',
                phase === 'stamped' ? 'bg-stamp' : 'bg-ledger'
              )}
            />
            <span className="font-landing-mono text-[11px] font-medium tracking-[0.08em] text-ink uppercase truncate">
              {HERO_CONTENT.stage.ledgerHeader}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-[6px] border border-line bg-surface px-2 py-1 font-landing-mono text-[11px] font-medium text-muted">
              {HERO_CONTENT.stage.sampleBadge}
            </span>

            <div className="flex items-center gap-1 motion-reduce:hidden">
              <button
                type="button"
                onClick={handleTogglePause}
                aria-pressed={isPaused}
                aria-label={
                  isPaused
                    ? HERO_CONTENT.stage.controls.resume
                    : HERO_CONTENT.stage.controls.pause
                }
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[8px] border border-line bg-surface px-3 font-landing-mono text-[11px] font-medium text-ink transition-colors duration-150 hover:border-ledger hover:text-ledger cursor-pointer"
              >
                {isPaused ? (
                  <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Pause className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {isPaused
                    ? HERO_CONTENT.stage.controls.resume
                    : HERO_CONTENT.stage.controls.pause}
                </span>
              </button>

              <button
                type="button"
                onClick={handleReplay}
                aria-label="Phát lại minh hoạ đối chiếu"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] border border-line bg-surface text-muted transition-colors duration-150 hover:border-ledger hover:text-ledger cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Khu vực 2 tệp nguồn: Tờ PDF (-3°) & Bảng Excel (+3°) */}
        <div className="border-b border-line bg-paper/40 px-4 py-4 sm:px-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Tờ PDF trượt vào từ trái, nghiêng -3° */}
            <motion.div
              key={`pdf-${cycle}`}
              initial={
                shouldReduceMotion
                  ? { opacity: 1, x: 0, rotate: -1.5 }
                  : { opacity: 0, x: -36, rotate: -6 }
              }
              animate={{
                opacity: 1,
                x: 0,
                rotate: phase === 'intake' ? -3 : -1.2,
              }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 0.65, ease: LEDGER_EASE }
              }
              className="flex items-center gap-3 rounded-[12px] border border-line bg-surface px-3.5 py-2.5 shadow-[0_1px_2px_rgb(20_33_28/0.05)]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-stamp/20 bg-[#FBEAE7] text-stamp">
                <FileText className="h-4.5 w-4.5" strokeWidth={1.9} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-landing-mono text-[10px] font-medium uppercase tracking-[0.08em] text-stamp">
                    {HERO_CONTENT.stage.pdfCard.tag}
                  </span>
                  <span className="truncate font-landing-mono text-xs font-medium text-ink">
                    {HERO_CONTENT.stage.pdfCard.fileName}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {HERO_CONTENT.stage.pdfCard.meta}
                </p>
              </div>
            </motion.div>

            {/* Bảng Excel trượt vào từ phải, nghiêng +3° */}
            <motion.div
              key={`xlsx-${cycle}`}
              initial={
                shouldReduceMotion
                  ? { opacity: 1, x: 0, rotate: 1.5 }
                  : { opacity: 0, x: 36, rotate: 6 }
              }
              animate={{
                opacity: 1,
                x: 0,
                rotate: phase === 'intake' ? 3 : 1.2,
              }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 0.65, delay: 0.08, ease: LEDGER_EASE }
              }
              className="flex items-center gap-3 rounded-[12px] border border-line bg-surface px-3.5 py-2.5 shadow-[0_1px_2px_rgb(20_33_28/0.05)]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-ledger/20 bg-ledger-soft text-ledger">
                <FileSpreadsheet className="h-4.5 w-4.5" strokeWidth={1.9} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-landing-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ledger">
                    {HERO_CONTENT.stage.excelCard.tag}
                  </span>
                  <span className="truncate font-landing-mono text-xs font-medium text-ink">
                    {HERO_CONTENT.stage.excelCard.fileName}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {HERO_CONTENT.stage.excelCard.meta}
                </p>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bảng kết quả đối chiếu + Vạch quét + Con dấu đỏ */}
        <div className="relative overflow-hidden">
          {/* Vạch quét màu ledger chạy từ trên xuống trong 1.4s (chỉ animate transform & opacity) */}
          {!shouldReduceMotion && phase === 'scanning' && (
            <motion.div
              key={`scan-${cycle}`}
              aria-hidden="true"
              initial={{ y: '-100%', opacity: 0 }}
              animate={{ y: '0%', opacity: [0, 1, 1, 0] }}
              transition={{ duration: 1.4, ease: LEDGER_EASE }}
              className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-end"
            >
              <div className="h-8 w-full bg-gradient-to-t from-ledger/14 to-transparent" />
              <div className="h-[2px] w-full bg-ledger" />
            </motion.div>
          )}

          {/* Header bảng (Desktop / Tablet >= sm) */}
          <div className="hidden grid-cols-[1.05fr_0.95fr_1.3fr_1.05fr] items-center gap-3 border-b border-line bg-paper/55 px-5 py-2.5 font-landing-mono text-[11px] font-medium uppercase tracking-[0.06em] text-muted sm:grid">
            <span>{HERO_CONTENT.stage.columns.code}</span>
            <span className="text-right">{HERO_CONTENT.stage.columns.invoice}</span>
            <span className="text-right">{HERO_CONTENT.stage.columns.excel}</span>
            <span className="text-right">{HERO_CONTENT.stage.columns.result}</span>
          </div>

          {/* 4 dòng dữ liệu mẫu */}
          <div className="divide-y divide-line">
            {SAMPLE_INVOICE_ROWS.map((row, index) => {
              const isRevealed = revealedRows > index;

              return (
                <div
                  key={row.id}
                  className={cn(
                    'relative px-4 py-3 transition-colors duration-200 sm:px-5 sm:py-3.5',
                    isRevealed ? ROW_TINT[row.status] : 'bg-surface'
                  )}
                >
                  {/* Desktop / Tablet row */}
                  <div className="hidden grid-cols-[1.05fr_0.95fr_1.3fr_1.05fr] items-center gap-3 sm:grid">
                    <div className="font-landing-mono text-[13px] font-medium text-ink">
                      {row.invoiceLabel}
                    </div>
                    <div className="text-right font-landing-mono text-[13px] text-ink tabular-nums">
                      {row.invoiceAmountText}
                    </div>
                    <div
                      className={cn(
                        'text-right font-landing-mono text-[12.5px] tabular-nums',
                        row.status === 'missing' && isRevealed
                          ? 'font-medium text-stamp'
                          : 'text-muted'
                      )}
                    >
                      {row.excelText}
                    </div>
                    <div className="flex justify-end">
                      {isRevealed ? (
                        <motion.div
                          initial={
                            shouldReduceMotion
                              ? { opacity: 1, y: 0 }
                              : { opacity: 0, y: 6 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.25, ease: LEDGER_EASE }}
                        >
                          <StatusBadge
                            status={row.status}
                            label={row.resultLabel}
                            compact
                          />
                        </motion.div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-paper px-2 py-1 font-landing-mono text-[11px] text-muted">
                          <span className="h-1.5 w-1.5 rounded-full bg-muted/50" />
                          Chờ soát
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Mobile compact layout (< sm, tránh cuộn ngang ở 360px) */}
                  <div className="space-y-2 sm:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-landing-mono text-[13px] font-medium text-ink">
                        {row.invoiceLabel}
                      </span>
                      {isRevealed ? (
                        <StatusBadge
                          status={row.status}
                          label={row.resultLabel}
                          compact
                        />
                      ) : (
                        <span className="rounded-[6px] border border-line bg-paper px-2 py-1 font-landing-mono text-[11px] text-muted">
                          Chờ soát
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="block text-[11px] text-muted">
                          {HERO_CONTENT.stage.columns.invoice}
                        </span>
                        <span className="font-landing-mono font-medium text-ink tabular-nums">
                          {row.invoiceAmountText}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] text-muted">
                          {HERO_CONTENT.stage.columns.excel}
                        </span>
                        <span
                          className={cn(
                            'font-landing-mono tabular-nums',
                            row.status === 'missing' && isRevealed
                              ? 'font-medium text-stamp'
                              : 'text-muted'
                          )}
                        >
                          {row.excelText}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Con dấu đỏ "LỆCH 180.000đ" đóng xuống với spring stiffness 420, damping 22 */}
          {phase === 'stamped' && (
            <motion.div
              key={`stamp-${cycle}-${shouldReduceMotion ? 'static' : 'anim'}`}
              aria-hidden="true"
              initial={
                shouldReduceMotion
                  ? { opacity: 0.94, scale: 1, rotate: -8 }
                  : { opacity: 0, scale: 1.8, rotate: -18 }
              }
              animate={{ opacity: 0.94, scale: 1, rotate: -8 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      type: 'spring',
                      stiffness: 420,
                      damping: 22,
                    }
              }
              className="pointer-events-none absolute right-4 top-[38%] z-30 select-none sm:right-6 sm:top-[34%]"
            >
              <div className="rounded-[6px] border-2 border-stamp bg-surface/92 px-3 py-1.5 shadow-[0_4px_12px_rgb(181_52_31/0.14)]">
                <div className="rounded-[3px] border border-dashed border-stamp/70 px-2.5 py-1 text-center">
                  <span className="block font-landing-mono text-[11px] font-medium uppercase tracking-[0.14em] text-stamp sm:text-xs">
                    {HERO_CONTENT.stage.stampText}
                  </span>
                </div>
              </div>
            </motion.div>
          )}

          {/* Dòng tổng kết chân sổ */}
          <div className="border-t-2 border-ink/15 bg-paper/85 px-4 py-3.5 sm:px-5">
            {/* Desktop / Tablet footer */}
            <div className="hidden grid-cols-[1.05fr_0.95fr_1.3fr_1.05fr] items-center gap-3 sm:grid">
              <span className="font-landing-mono text-xs font-medium uppercase tracking-[0.08em] text-ink">
                {HERO_CONTENT.stage.totals.label}
              </span>
              <span className="text-right font-landing-mono text-[13px] font-medium text-ink tabular-nums">
                {HERO_CONTENT.stage.totals.invoiceTotalText}
              </span>
              <span className="text-right font-landing-mono text-[13px] font-medium text-ink tabular-nums">
                {HERO_CONTENT.stage.totals.excelTotalText}
              </span>
              <span
                className={cn(
                  'text-right font-landing-mono text-[13px] font-medium tabular-nums transition-opacity duration-200',
                  phase === 'stamped' ? 'text-stamp opacity-100' : 'text-muted opacity-70'
                )}
              >
                {phase === 'stamped'
                  ? HERO_CONTENT.stage.totals.diffTotalText
                  : 'Đang tổng hợp...'}
              </span>
            </div>

            {/* Mobile footer */}
            <div className="space-y-1.5 sm:hidden">
              <div className="flex items-center justify-between text-xs">
                <span className="font-landing-mono uppercase tracking-[0.06em] text-muted">
                  Tổng hoá đơn / Excel
                </span>
                <span className="font-landing-mono font-medium text-ink tabular-nums">
                  {HERO_CONTENT.stage.totals.invoiceTotalText} /{' '}
                  {HERO_CONTENT.stage.totals.excelTotalText}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-1.5">
                <span className="font-landing-mono text-xs font-medium uppercase text-ink">
                  Kết luận
                </span>
                <span className="font-landing-mono text-xs font-medium text-stamp tabular-nums">
                  {phase === 'stamped'
                    ? HERO_CONTENT.stage.totals.diffTotalText
                    : 'Đang tổng hợp...'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Thanh trạng thái diễn tiến ở đáy khung */}
        <div className="flex items-center justify-between border-t border-line bg-surface px-4 py-2.5 text-xs text-muted sm:px-5">
          <span className="font-landing-mono text-[11px]" aria-live="polite">
            {isPaused ? 'Đã tạm dừng minh hoạ' : phaseStatusText}
          </span>
          <span className="font-landing-mono text-[11px] tabular-nums">
            {revealedRows}/{SAMPLE_INVOICE_ROWS.length} dòng
          </span>
        </div>
      </motion.div>
    </div>
  );
}
