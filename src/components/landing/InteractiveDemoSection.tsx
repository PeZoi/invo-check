'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, ScanLine } from 'lucide-react';
import {
  AnimatePresence,
  LayoutGroup,
  animate,
  motion,
} from 'motion/react';
import {
  HERO_CONTENT,
  INTERACTIVE_DEMO_CONTENT,
  LEDGER_EASE,
  SAMPLE_INVOICE_ROWS,
  type ReconciliationStatus,
} from '@/lib/landing-content';
import { StatusBadge } from '@/components/landing/StatusBadge';
import { RevealOnScroll } from '@/components/landing/RevealOnScroll';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';
import { cn } from '@/lib/utils/cn';

type DemoState = 'idle' | 'scanning' | 'done';
type FilterKey = (typeof INTERACTIVE_DEMO_CONTENT.filters)[number]['key'];

const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

function formatVnd(amount: number): string {
  return `${VND_FORMATTER.format(Math.round(amount))}đ`;
}

const ROW_HIGHLIGHT: Record<ReconciliationStatus, string> = {
  matched: 'bg-surface',
  amount_mismatch: 'bg-amber-soft/55',
  wrong_owner: 'bg-amber-soft/45',
  missing: 'bg-[#FBEAE7]/75',
};

interface DiffCounterProps {
  demoState: DemoState;
  runId: number;
  reducedMotion: boolean;
}

/**
 * Tách riêng bộ đếm số tiền và cập nhật trực tiếp textContent qua ref
 * để không gây re-render toàn bộ bảng (tránh khựng khung hình khi quét).
 */
function AnimatedDiffCounter({ demoState, runId, reducedMotion }: DiffCounterProps) {
  const valueRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const node = valueRef.current;
    if (!node) return;

    if (demoState === 'idle') {
      node.textContent = '0đ';
      return;
    }

    const target = HERO_CONTENT.stage.totals.diffTotal;
    if (reducedMotion || demoState === 'done') {
      node.textContent = formatVnd(target);
      return;
    }

    node.textContent = '0đ';
    const controls = animate(0, target, {
      duration: 1.05,
      ease: LEDGER_EASE,
      onUpdate: (latest) => {
        if (valueRef.current) {
          valueRef.current.textContent = formatVnd(latest);
        }
      },
    });

    return () => {
      controls.stop();
    };
  }, [demoState, runId, reducedMotion]);

  return (
    <p
      ref={valueRef}
      aria-live="polite"
      className={cn(
        'landing-big-mono mt-1.5 transition-colors duration-200',
        demoState === 'idle' ? 'text-ink' : 'text-stamp'
      )}
    >
      0đ
    </p>
  );
}

export function InteractiveDemoSection() {
  const shouldReduceMotion = useSafeReducedMotion();

  const [demoState, setDemoState] = useState<DemoState>('idle');
  const [revealedCount, setRevealedCount] = useState(0);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [scanRunId, setScanRunId] = useState(0);

  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const clearPendingTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearPendingTimers();
    };
  }, []);

  const handleRunReconcile = () => {
    clearPendingTimers();
    setActiveFilter('all');

    if (shouldReduceMotion) {
      setDemoState('done');
      setRevealedCount(SAMPLE_INVOICE_ROWS.length);
      return;
    }

    setDemoState('scanning');
    setRevealedCount(0);
    setScanRunId((prev) => prev + 1);

    // Đồng bộ chính xác thời điểm vạch quét đi qua từng dòng (1.05s tổng)
    SAMPLE_INVOICE_ROWS.forEach((_, idx) => {
      timersRef.current.push(
        setTimeout(() => {
          setRevealedCount(idx + 1);
        }, 210 + idx * 215)
      );
    });

    timersRef.current.push(
      setTimeout(() => {
        setDemoState('done');
      }, 1080)
    );
  };

  const handleReset = () => {
    clearPendingTimers();
    setDemoState('idle');
    setRevealedCount(0);
    setActiveFilter('all');
  };

  const visibleRows = useMemo(() => {
    if (demoState !== 'done' || activeFilter === 'all') {
      return [...SAMPLE_INVOICE_ROWS];
    }
    return SAMPLE_INVOICE_ROWS.filter((row) => row.status === activeFilter);
  }, [activeFilter, demoState]);

  const filterCounts = useMemo<Record<FilterKey, number>>(() => {
    return {
      all: SAMPLE_INVOICE_ROWS.length,
      missing: SAMPLE_INVOICE_ROWS.filter((r) => r.status === 'missing').length,
      wrong_owner: SAMPLE_INVOICE_ROWS.filter((r) => r.status === 'wrong_owner').length,
      amount_mismatch: SAMPLE_INVOICE_ROWS.filter((r) => r.status === 'amount_mismatch')
        .length,
    };
  }, []);

  const enableLayoutSort = !shouldReduceMotion && demoState === 'done';

  return (
    <section
      id="thu-soat-loi"
      aria-labelledby="interactive-demo-heading"
      className="landing-section-space border-b border-line bg-paper"
    >
      <div className="landing-container">
        <RevealOnScroll className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[58ch]">
            <div className="inline-flex items-center gap-2.5">
              <span aria-hidden="true" className="h-[2px] w-6 bg-ledger" />
              <p className="landing-eyebrow text-ledger">
                {INTERACTIVE_DEMO_CONTENT.eyebrow}
              </p>
            </div>
            <h2 id="interactive-demo-heading" className="landing-h2 mt-4 text-ink">
              {INTERACTIVE_DEMO_CONTENT.title}
            </h2>
            <p className="landing-lead mt-4 text-muted">
              {INTERACTIVE_DEMO_CONTENT.subtitle}
            </p>
          </div>

          {/* Con số chênh lệch lớn chạy mượt từ 0 -> 3.930.000đ không gây re-render bảng */}
          <div className="rounded-[16px] border border-line bg-surface px-5 py-4 lg:min-w-[290px]">
            <p className="font-landing-mono text-[11px] uppercase tracking-[0.1em] text-muted">
              {INTERACTIVE_DEMO_CONTENT.diffMetricLabel}
            </p>
            <AnimatedDiffCounter
              demoState={demoState}
              runId={scanRunId}
              reducedMotion={shouldReduceMotion}
            />
          </div>
        </RevealOnScroll>

        {/* Khung Demo tương tác bo 20px */}
        <div className="mt-10 overflow-hidden rounded-[20px] border border-line bg-surface shadow-[var(--shadow-ledger)]">
          {/* Thanh điều khiển: giữ độ rộng ổn định để bấm Đối chiếu ngay không bị nhảy bố cục */}
          <div className="flex flex-col gap-4 border-b border-line bg-paper/75 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRunReconcile}
                disabled={demoState === 'scanning'}
                className="landing-btn-text inline-flex h-12 min-h-[48px] min-w-[178px] items-center justify-center gap-2 rounded-[8px] bg-ledger px-6 text-surface transition-colors duration-150 hover:bg-[#0B4936] disabled:cursor-not-allowed disabled:opacity-80 cursor-pointer"
              >
                {demoState === 'scanning' ? (
                  <ScanLine className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                )}
                <span>
                  {demoState === 'scanning'
                    ? INTERACTIVE_DEMO_CONTENT.runningButtonLabel
                    : INTERACTIVE_DEMO_CONTENT.runButtonLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                disabled={demoState === 'idle'}
                className="landing-btn-text inline-flex h-12 min-h-[48px] items-center justify-center gap-2 rounded-[8px] border border-line bg-surface px-5 text-ink transition-[border-color,color,opacity] duration-150 hover:border-ledger hover:text-ledger disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>{INTERACTIVE_DEMO_CONTENT.resetButtonLabel}</span>
              </button>

              <span className="rounded-[6px] border border-line bg-surface px-2.5 py-1.5 font-landing-mono text-[11px] font-medium text-muted">
                {INTERACTIVE_DEMO_CONTENT.sampleBadge}
              </span>
            </div>

            {/* Bộ lọc trạng thái */}
            <div
              role="group"
              aria-label="Lọc kết quả đối chiếu theo loại lỗi"
              className="flex flex-wrap items-center gap-2"
            >
              {INTERACTIVE_DEMO_CONTENT.filters.map((filter) => {
                const isSelected = activeFilter === filter.key;
                const isDisabled = demoState !== 'done' && filter.key !== 'all';
                return (
                  <button
                    key={filter.key}
                    type="button"
                    disabled={isDisabled}
                    title={
                      isDisabled
                        ? 'Bấm “Đối chiếu ngay” trước để lọc theo loại lỗi'
                        : undefined
                    }
                    aria-pressed={isSelected}
                    onClick={() => setActiveFilter(filter.key)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border px-3.5 font-landing-mono text-xs font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
                      isSelected
                        ? 'border-ink bg-ink text-surface'
                        : 'border-line bg-surface text-muted hover:border-ledger hover:text-ink'
                    )}
                  >
                    <span>{filter.label}</span>
                    <span
                      className={cn(
                        'rounded-[4px] px-1.5 py-0.5 text-[11px] tabular-nums',
                        isSelected
                          ? 'bg-white/15 text-lime'
                          : 'bg-paper text-muted'
                      )}
                    >
                      {filterCounts[filter.key]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Khu vực bảng (Desktop/Tablet >= md) & Card list (Mobile < md) */}
          <div className="relative overflow-hidden">
            {/* Vạch quét màu ledger chạy mượt trên GPU compositor layer */}
            {!shouldReduceMotion && demoState === 'scanning' && (
              <motion.div
                key={`demo-scan-${scanRunId}`}
                aria-hidden="true"
                initial={{ y: '-100%', opacity: 0 }}
                animate={{ y: '0%', opacity: [0, 1, 1, 0] }}
                transition={{
                  y: { duration: 1.05, ease: [0.25, 0.1, 0.25, 1] },
                  opacity: { duration: 1.05, times: [0, 0.08, 0.88, 1] },
                }}
                style={{ willChange: 'transform, opacity' }}
                className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-end"
              >
                <div className="h-12 w-full bg-gradient-to-t from-ledger/15 to-transparent" />
                <div className="h-[2px] w-full bg-ledger" />
              </motion.div>
            )}

            {/* Header bảng cho Desktop / Tablet */}
            <div className="hidden grid-cols-[1.1fr_1fr_1.2fr_1.1fr] items-center gap-4 border-b border-line bg-paper/55 px-6 py-3 font-landing-mono text-xs font-medium uppercase tracking-[0.06em] text-muted md:grid">
              <span>{HERO_CONTENT.stage.columns.code}</span>
              <span className="text-right">{HERO_CONTENT.stage.columns.invoice}</span>
              <span className="text-right">{HERO_CONTENT.stage.columns.excel}</span>
              <span className="text-right">{HERO_CONTENT.stage.columns.result}</span>
            </div>

            {/* Danh sách dòng với LayoutGroup chỉ kích hoạt layout sort khi người dùng lọc sau lúc quét xong */}
            <LayoutGroup id="interactive-demo-rows">
              {/* Desktop / Tablet rows */}
              <div className="hidden divide-y divide-line md:block">
                <AnimatePresence mode="popLayout" initial={false}>
                  {visibleRows.map((row) => {
                    const originalIndex = SAMPLE_INVOICE_ROWS.findIndex(
                      (item) => item.id === row.id
                    );
                    const isRevealed =
                      demoState === 'done' ||
                      (demoState === 'scanning' && revealedCount > originalIndex);

                    return (
                      <motion.div
                        key={row.id}
                        layout={enableLayoutSort ? 'position' : false}
                        initial={
                          shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }
                        }
                        transition={{ duration: 0.28, ease: LEDGER_EASE }}
                        className={cn(
                          'grid grid-cols-[1.1fr_1fr_1.2fr_1.1fr] items-center gap-4 px-6 py-4 transition-colors duration-250',
                          isRevealed ? ROW_HIGHLIGHT[row.status] : 'bg-surface'
                        )}
                      >
                        <span className="font-landing-mono text-sm font-medium text-ink">
                          {row.invoiceLabel}
                        </span>
                        <span className="text-right font-landing-mono text-sm text-ink tabular-nums">
                          {row.invoiceAmountText}
                        </span>
                        <span
                          className={cn(
                            'text-right font-landing-mono text-sm tabular-nums',
                            row.status === 'missing' && isRevealed
                              ? 'font-medium text-stamp'
                              : 'text-muted'
                          )}
                        >
                          {row.excelText}
                        </span>
                        <div className="flex justify-end">
                          {isRevealed ? (
                            <motion.div
                              initial={
                                shouldReduceMotion
                                  ? false
                                  : { opacity: 0, y: 5 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.22, ease: LEDGER_EASE }}
                            >
                              <StatusBadge status={row.status} label={row.resultLabel} />
                            </motion.div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-paper px-2.5 py-1 font-landing-mono text-xs text-muted">
                              Chưa đối chiếu
                            </span>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              {/* Mobile: mỗi dòng là một card độc lập (< md) */}
              <div className="space-y-3 bg-paper/45 p-4 md:hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  {visibleRows.map((row) => {
                    const originalIndex = SAMPLE_INVOICE_ROWS.findIndex(
                      (item) => item.id === row.id
                    );
                    const isRevealed =
                      demoState === 'done' ||
                      (demoState === 'scanning' && revealedCount > originalIndex);

                    return (
                      <motion.div
                        key={`mobile-${row.id}`}
                        layout={enableLayoutSort ? 'position' : false}
                        initial={
                          shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }
                        }
                        transition={{ duration: 0.26, ease: LEDGER_EASE }}
                        className={cn(
                          'rounded-[14px] border border-line p-4 transition-colors duration-250',
                          isRevealed ? ROW_HIGHLIGHT[row.status] : 'bg-surface'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                          <span className="font-landing-mono text-sm font-medium text-ink">
                            {row.invoiceLabel}
                          </span>
                          {isRevealed ? (
                            <motion.div
                              initial={
                                shouldReduceMotion
                                  ? false
                                  : { opacity: 0, y: 4 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.2, ease: LEDGER_EASE }}
                            >
                              <StatusBadge
                                status={row.status}
                                label={row.resultLabel}
                                compact
                              />
                            </motion.div>
                          ) : (
                            <span className="rounded-[6px] border border-line bg-paper px-2 py-1 font-landing-mono text-[11px] text-muted">
                              Chưa đối chiếu
                            </span>
                          )}
                        </div>

                        <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <dt className="text-muted">
                              {HERO_CONTENT.stage.columns.invoice}
                            </dt>
                            <dd className="mt-0.5 font-landing-mono text-sm font-medium text-ink tabular-nums">
                              {row.invoiceAmountText}
                            </dd>
                          </div>
                          <div className="text-right">
                            <dt className="text-muted">
                              {HERO_CONTENT.stage.columns.excel}
                            </dt>
                            <dd
                              className={cn(
                                'mt-0.5 font-landing-mono text-sm tabular-nums',
                                row.status === 'missing' && isRevealed
                                  ? 'font-medium text-stamp'
                                  : 'text-ink'
                              )}
                            >
                              {row.excelText}
                            </dd>
                          </div>
                        </dl>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </LayoutGroup>

            {/* Dòng tổng cộng */}
            <div className="border-t-2 border-ink/15 bg-paper/85 px-4 py-4 sm:px-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 font-landing-mono text-xs sm:text-sm tabular-nums">
                  <span className="font-medium text-ink">
                    Tổng hoá đơn: {HERO_CONTENT.stage.totals.invoiceTotalText}
                  </span>
                  <span className="text-muted">
                    Tổng Excel: {HERO_CONTENT.stage.totals.excelTotalText}
                  </span>
                </div>
                <span
                  className={cn(
                    'font-landing-mono text-sm font-medium tabular-nums',
                    demoState === 'done' ? 'text-stamp' : 'text-muted'
                  )}
                >
                  {demoState === 'done'
                    ? HERO_CONTENT.stage.totals.diffTotalText
                    : 'Bấm “Đối chiếu ngay” để xem kết quả'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
