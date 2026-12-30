'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileX2,
  UserRoundX,
} from 'lucide-react';
import { AnimatePresence, motion, useInView } from 'motion/react';
import {
  BENTO_CONTENT,
  LEDGER_EASE,
  SAMPLE_INVOICE_ROWS,
  type ReconciliationStatus,
} from '@/lib/landing-content';
import { StatusBadge } from '@/components/landing/StatusBadge';
import { RevealOnScroll } from '@/components/landing/RevealOnScroll';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';
import { cn } from '@/lib/utils/cn';

interface BentoCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

/**
 * Khung card Bento: padding 32px (mobile 24px), hover nâng 4px, viền chuyển ledger,
 * kèm quầng sáng rất nhẹ đi theo con trỏ (tắt khi reduced motion).
 */
function BentoCard({ children, className, delay = 0 }: BentoCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useSafeReducedMotion();

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    cardRef.current.style.setProperty('--mx', `${x}px`);
    cardRef.current.style.setProperty('--my', `${y}px`);
  };

  return (
    <motion.article
      ref={cardRef}
      onMouseMove={handleMouseMove}
      initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: 0.6, delay, ease: LEDGER_EASE }
      }
      className={cn(
        'group relative flex flex-col justify-between overflow-hidden rounded-[16px] border border-line bg-surface p-6 transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-ledger lg:p-8',
        className
      )}
    >
      {/* Quầng sáng rất nhẹ đi theo con trỏ (ẩn bằng CSS khi reduced motion) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100 motion-reduce:hidden"
        style={{
          background:
            'radial-gradient(300px circle at var(--mx, 50%) var(--my, 50%), rgba(15, 92, 69, 0.065), transparent 72%)',
        }}
      />
      <div className="relative z-10 flex h-full flex-col justify-between gap-6">
        {children}
      </div>
    </motion.article>
  );
}

const ERROR_RULE_ICONS = {
  amount_mismatch: AlertTriangle,
  wrong_owner: UserRoundX,
  missing: FileX2,
} as const;

/** Card 1 (7 cột, cao 2 hàng): 3 quy tắc bắt lỗi đồng bộ cùng bảng mini, dòng lỗi nhấp sáng lần lượt */
function AutoReconcileVisual({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { amount: 0.25 });
  const errorIndices = [1, 2, 3];
  const [pulseStep, setPulseStep] = useState(0);

  useEffect(() => {
    if (reducedMotion || !inView) return;
    const timer = setInterval(() => {
      setPulseStep((prev) => (prev + 1) % errorIndices.length);
    }, 1600);
    return () => clearInterval(timer);
  }, [errorIndices.length, inView, reducedMotion]);

  const activeErrorRow = errorIndices[pulseStep];
  const activeStatus = SAMPLE_INVOICE_ROWS[activeErrorRow].status;

  const rowBg = (status: ReconciliationStatus, isHighlighted: boolean) => {
    if (!isHighlighted) return 'bg-surface';
    if (status === 'missing') return 'bg-[#FBEAE7]';
    return 'bg-amber-soft/85';
  };

  return (
    <div ref={containerRef} className="flex flex-1 flex-col justify-between gap-5">
      {/* 3 quy tắc bắt lỗi liên kết trực tiếp với dòng đang nhấp sáng */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {BENTO_CONTENT.cards.autoReconcile.errorRules.map((rule) => {
          const Icon = ERROR_RULE_ICONS[rule.status];
          const isCurrent = !reducedMotion && activeStatus === rule.status;
          const isMissing = rule.status === 'missing';

          return (
            <div
              key={rule.status}
              className={cn(
                'rounded-[12px] border px-3.5 py-3 transition-colors duration-300',
                isCurrent
                  ? isMissing
                    ? 'border-stamp/45 bg-[#FBEAE7]/85'
                    : 'border-amber/45 bg-amber-soft/80'
                  : 'border-line bg-paper/55'
              )}
            >
              <div className="flex items-center gap-2">
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    isMissing ? 'text-stamp' : 'text-amber'
                  )}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="font-landing-mono text-xs font-medium text-ink">
                  {rule.title}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {rule.note}
              </p>
            </div>
          );
        })}
      </div>

      {/* Bảng đối chiếu mini lấp đầy phần dưới một cách cân đối */}
      <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-[14px] border border-line bg-paper/50">
        <div>
          <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-2.5">
            <span className="font-landing-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ink">
              Sổ đối chiếu nhanh
            </span>
            <span className="font-landing-mono text-[11px] text-muted">
              {BENTO_CONTENT.cards.autoReconcile.sampleTag}
            </span>
          </div>

          {/* Tiêu đề cột rõ ràng trên màn hình >= sm */}
          <div className="hidden grid-cols-[1.05fr_0.9fr_1.15fr_1fr] items-center gap-2 border-b border-line bg-paper/45 px-4 py-2 font-landing-mono text-[10px] font-medium uppercase tracking-[0.06em] text-muted sm:grid">
            <span>Mã hoá đơn</span>
            <span className="text-right">Theo PDF</span>
            <span className="text-right">Theo Excel</span>
            <span className="text-right">Trạng thái</span>
          </div>

          <div className="divide-y divide-line">
            {SAMPLE_INVOICE_ROWS.map((row, idx) => {
              const isError = row.status !== 'matched';
              const isHighlighted = !reducedMotion && idx === activeErrorRow;

              return (
                <div
                  key={row.id}
                  className={cn(
                    'px-4 py-3.5 transition-colors duration-300',
                    reducedMotion && isError
                      ? row.status === 'missing'
                        ? 'bg-[#FBEAE7]/60'
                        : 'bg-amber-soft/45'
                      : rowBg(row.status, isHighlighted)
                  )}
                >
                  {/* Desktop / Tablet aligned columns */}
                  <div className="hidden grid-cols-[1.05fr_0.9fr_1.15fr_1fr] items-center gap-2 sm:grid">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full transition-opacity duration-200',
                          row.status === 'matched'
                            ? 'bg-ledger'
                            : row.status === 'missing'
                              ? 'bg-stamp'
                              : 'bg-amber',
                          isHighlighted ? 'opacity-100' : 'opacity-45'
                        )}
                      />
                      <span className="truncate font-landing-mono text-xs font-medium text-ink">
                        {row.invoiceLabel}
                      </span>
                    </div>
                    <span className="text-right font-landing-mono text-xs text-ink tabular-nums">
                      {row.invoiceAmountText}
                    </span>
                    <span
                      className={cn(
                        'text-right font-landing-mono text-xs tabular-nums',
                        row.status === 'missing' ? 'font-medium text-stamp' : 'text-muted'
                      )}
                    >
                      {row.excelText}
                    </span>
                    <div className="flex justify-end">
                      <StatusBadge status={row.status} label={row.resultLabel} compact />
                    </div>
                  </div>

                  {/* Mobile compact row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:hidden">
                    <div className="min-w-0">
                      <span className="block font-landing-mono text-xs font-medium text-ink">
                        {row.invoiceLabel}
                      </span>
                      <p className="mt-0.5 font-landing-mono text-[11px] text-muted tabular-nums">
                        PDF: {row.invoiceAmountText} · Excel: {row.excelText}
                      </p>
                    </div>
                    <StatusBadge status={row.status} label={row.resultLabel} compact />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper/90 px-4 py-3 font-landing-mono text-xs tabular-nums">
          <span className="text-muted">
            PDF <strong className="font-medium text-ink">29.850.000đ</strong> · Excel{' '}
            <strong className="font-medium text-ink">25.920.000đ</strong>
          </span>
          <span className="font-medium text-stamp">Chênh 3.930.000đ</span>
        </div>
      </div>
    </div>
  );
}

/** Card 2 (5 cột): Chồng trang PDF, hover thì xoè ra */
function MultiPagePdfVisual() {
  return (
    <div className="relative flex h-[140px] items-center justify-center rounded-[12px] border border-line bg-paper/55">
      {/* Trang 3 (sau cùng) */}
      <div
        aria-hidden="true"
        className="absolute h-[96px] w-[116px] rounded-[10px] border border-line bg-surface p-2.5 shadow-sm transition-transform duration-300 ease-[var(--ease-ledger)] -rotate-3 translate-x-0 group-hover:-translate-x-10 group-hover:-rotate-12"
      >
        <div className="font-landing-mono text-[9px] text-muted">TRANG 03</div>
        <div className="mt-2 space-y-1.5">
          <div className="h-1.5 w-4/5 rounded-full bg-paper" />
          <div className="h-1.5 w-3/5 rounded-full bg-paper" />
        </div>
      </div>

      {/* Trang 2 (giữa) */}
      <div
        aria-hidden="true"
        className="absolute h-[96px] w-[116px] rounded-[10px] border border-line bg-surface p-2.5 shadow-sm transition-transform duration-300 ease-[var(--ease-ledger)] rotate-3 translate-x-0 group-hover:translate-x-10 group-hover:rotate-12"
      >
        <div className="font-landing-mono text-[9px] text-muted">TRANG 02</div>
        <div className="mt-2 space-y-1.5">
          <div className="h-1.5 w-4/5 rounded-full bg-paper" />
          <div className="h-1.5 w-2/3 rounded-full bg-paper" />
        </div>
      </div>

      {/* Trang 1 (trên cùng) */}
      <div className="relative z-10 h-[96px] w-[116px] rounded-[10px] border border-ink/20 bg-surface p-2.5 shadow-[0_10px_20px_-14px_rgb(20_33_28/0.35)] transition-transform duration-300 ease-[var(--ease-ledger)] group-hover:-translate-y-1.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 font-landing-mono text-[9px] font-medium text-stamp">
            <FileText className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
            PDF
          </span>
          <span className="font-landing-mono text-[9px] text-muted">01/03</span>
        </div>
        <div className="mt-2 space-y-1.5">
          <div className="h-1.5 w-4/5 rounded-full bg-line/70" />
          <div className="h-1.5 w-3/5 rounded-full bg-paper" />
          <div className="mt-2.5 border-t border-line pt-1.5 font-landing-mono text-[10px] font-medium text-ink tabular-nums">
            12.500.000đ
          </div>
        </div>
      </div>
    </div>
  );
}

/** Card 3 (5 cột): Biểu đồ cột SVG, cột mọc lên khi vào khung nhìn */
function MonthlyStatsVisual({ reducedMotion }: { reducedMotion: boolean }) {
  const chartRef = useRef<HTMLDivElement>(null);
  const inView = useInView(chartRef, { once: true, amount: 0.45 });
  const bars = BENTO_CONTENT.cards.monthlyStats.bars;

  return (
    <div
      ref={chartRef}
      className="rounded-[12px] border border-line bg-paper/55 px-4 pb-3 pt-4"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-landing-mono text-[10px] uppercase tracking-[0.08em] text-muted">
          Doanh số 6 tháng
        </span>
        <span className="font-landing-mono text-[10px] text-muted">
          {BENTO_CONTENT.cards.monthlyStats.sampleTag}
        </span>
      </div>

      <svg
        viewBox="0 0 280 112"
        role="img"
        aria-label="Biểu đồ minh hoạ doanh số 6 tháng từ tháng 7 đến tháng 12"
        className="h-[112px] w-full overflow-visible"
      >
        {/* Đường kẻ ngang sổ kế toán */}
        {[20, 50, 80].map((y) => (
          <line
            key={y}
            x1="4"
            y1={y}
            x2="276"
            y2={y}
            stroke="#DCD8CC"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        ))}

        {/* Đường chân biểu đồ */}
        <line x1="4" y1="90" x2="276" y2="90" stroke="#14211C" strokeOpacity="0.22" strokeWidth="1" />

        {bars.map((bar, index) => {
          const barHeight = Math.round((bar.value / 100) * 74);
          const x = 14 + index * 44;
          const y = 90 - barHeight;
          const isLatest = index === bars.length - 1;

          return (
            <g key={bar.month}>
              <motion.rect
                x={x}
                y={y}
                width="26"
                height={barHeight}
                rx="4"
                fill={isLatest ? '#0F5C45' : '#0F5C45'}
                fillOpacity={isLatest ? 1 : 0.28}
                style={{ transformOrigin: `${x + 13}px 90px` }}
                initial={reducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                animate={inView || reducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.55,
                        delay: 0.08 + index * 0.07,
                        ease: LEDGER_EASE,
                      }
                }
              />
              <text
                x={x + 13}
                y="106"
                textAnchor="middle"
                fill="#55625B"
                fontSize="10"
                className="font-landing-mono"
              >
                {bar.month}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Card 4 (4 cột): Đồng bộ nhiều máy qua tài khoản */
function BrowserStorageVisual() {
  return (
    <div className="flex h-[120px] items-center justify-center rounded-[12px] border border-line bg-paper/55 px-4">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-14 flex-col items-center justify-center rounded-[8px] border border-line-strong bg-surface text-ink">
          <span className="font-landing-mono text-[9px] text-muted">VP</span>
          <span className="text-[10px] font-semibold">Máy 1</span>
        </div>
        <div className="relative flex h-12 w-12 items-center justify-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 80 80"
            className="landing-spin-slow absolute inset-0 h-12 w-12"
          >
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              stroke="#0F5C45"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="6 6"
            />
          </svg>
          <span className="h-2.5 w-2.5 rounded-full bg-ledger" />
        </div>
        <div className="flex h-11 w-14 flex-col items-center justify-center rounded-[8px] border border-ledger/35 bg-ledger-soft text-ledger">
          <span className="font-landing-mono text-[9px]">NHÀ</span>
          <span className="text-[10px] font-semibold">Máy 2</span>
        </div>
      </div>
    </div>
  );
}

/** Card 5 (4 cột): File .xlsx rơi vào khay khi hover */
function ExcelBackupVisual() {
  return (
    <div className="flex h-[120px] flex-col items-center justify-center rounded-[12px] border border-line bg-paper/55 px-4">
      {/* Tệp .xlsx rơi vào khay khi hover card */}
      <div className="z-10 inline-flex items-center gap-1.5 rounded-[8px] border border-ledger/30 bg-surface px-3 py-1.5 font-landing-mono text-[11px] font-medium text-ledger shadow-xs transition-transform duration-300 ease-[var(--ease-ledger)] -translate-y-1.5 group-hover:translate-y-2.5">
        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>.xlsx</span>
      </div>

      {/* Khay nhận file */}
      <div className="mt-1 flex h-9 w-36 items-center justify-center gap-1.5 rounded-b-[10px] rounded-t-[4px] border border-t-0 border-line bg-surface px-3 text-muted transition-colors duration-200 group-hover:border-ledger group-hover:bg-ledger-soft/50 group-hover:text-ledger">
        <Download className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        <span className="font-landing-mono text-[10px] uppercase tracking-[0.06em]">
          Khay sao lưu
        </span>
      </div>
    </div>
  );
}

const FLAP_STATES = [
  {
    key: 'matched',
    label: 'Khớp',
    className: 'border-ledger/25 bg-ledger-soft text-ledger',
    Icon: CheckCircle2,
  },
  {
    key: 'amount_mismatch',
    label: 'Lệch tiền',
    className: 'border-amber/25 bg-amber-soft text-amber',
    Icon: AlertTriangle,
  },
  {
    key: 'wrong_owner',
    label: 'Nhầm người',
    className: 'border-amber/25 bg-amber-soft text-amber',
    Icon: UserRoundX,
  },
  {
    key: 'missing',
    label: 'Thiếu',
    className: 'border-stamp/25 bg-[#FBEAE7] text-stamp',
    Icon: FileX2,
  },
] as const;

/** Card 6 (4 cột): Bốn nhãn Khớp, Lệch tiền, Nhầm người, Thiếu lật như bảng sân bay */
function SplitFlapStatusVisual({ reducedMotion }: { reducedMotion: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reducedMotion || !inView) return;
    const timer = setInterval(() => {
      setTick((prev) => prev + 1);
    }, 2000);
    return () => clearInterval(timer);
  }, [inView, reducedMotion]);

  return (
    <div
      ref={ref}
      className="grid min-h-[120px] grid-cols-2 place-items-center gap-2 rounded-[12px] border border-line bg-paper/55 p-3"
    >
      {FLAP_STATES.map((item, idx) => {
        const isFlippingSlot = !reducedMotion && tick > 0 && tick % 4 === idx;
        const Icon = item.Icon;

        return (
          <div
            key={item.key}
            style={{ perspective: 400 }}
            className="relative w-full"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`${item.key}-${isFlippingSlot ? tick : 'base'}`}
                initial={
                  reducedMotion
                    ? { rotateX: 0, opacity: 1 }
                    : { rotateX: -85, opacity: 0.35 }
                }
                animate={{ rotateX: 0, opacity: 1 }}
                exit={
                  reducedMotion
                    ? { opacity: 1 }
                    : { rotateX: 85, opacity: 0.35 }
                }
                transition={{ duration: 0.32, ease: LEDGER_EASE }}
                className={cn(
                  'relative flex w-full items-center justify-center gap-1.5 rounded-[8px] border px-2.5 py-2 font-landing-mono text-[11px] font-medium whitespace-nowrap shadow-[0_2px_0_rgb(20_33_28/0.08)]',
                  item.className
                )}
              >
                {/* Rãnh ngang giữa bảng lật sân bay */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-ink/8"
                />
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>{item.label}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

export function FeaturesBentoSection() {
  const shouldReduceMotion = useSafeReducedMotion();

  return (
    <section
      id="tinh-nang"
      aria-labelledby="features-bento-heading"
      className="landing-section-space scroll-mt-16 border-b border-line bg-paper md:scroll-mt-[72px]"
    >
      <div className="landing-container">
        <RevealOnScroll className="max-w-[64ch]">
          <div className="inline-flex items-center gap-2.5">
            <span aria-hidden="true" className="h-[2px] w-6 bg-ledger" />
            <p className="landing-eyebrow text-ledger">
              {BENTO_CONTENT.eyebrow}
            </p>
          </div>
          <h2 id="features-bento-heading" className="landing-h2 mt-4 text-ink">
            {BENTO_CONTENT.title}
          </h2>
          <p className="landing-lead mt-4 text-muted">
            {BENTO_CONTENT.subtitle}
          </p>
        </RevealOnScroll>

        {/* Lưới Bento 12 cột */}
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* 1. Đối chiếu tự động: 7 cột, cao 2 hàng */}
          <BentoCard
            delay={0}
            className="md:col-span-12 lg:col-span-7 lg:row-span-2"
          >
            <div>
              <p className="landing-eyebrow text-ledger">
                {BENTO_CONTENT.cards.autoReconcile.eyebrow}
              </p>
              <h3 className="landing-h3 mt-2.5 text-ink">
                {BENTO_CONTENT.cards.autoReconcile.title}
              </h3>
              <p className="landing-body mt-2 text-muted">
                {BENTO_CONTENT.cards.autoReconcile.description}
              </p>
            </div>
            <AutoReconcileVisual reducedMotion={shouldReduceMotion} />
          </BentoCard>

          {/* 2. PDF nhiều trang: 5 cột */}
          <BentoCard delay={0.08} className="md:col-span-6 lg:col-span-5">
            <div>
              <p className="landing-eyebrow text-ledger">
                {BENTO_CONTENT.cards.multiPagePdf.eyebrow}
              </p>
              <h3 className="landing-h3 mt-2 text-ink">
                {BENTO_CONTENT.cards.multiPagePdf.title}
              </h3>
              <p className="landing-small mt-2 text-muted">
                {BENTO_CONTENT.cards.multiPagePdf.description}
              </p>
            </div>
            <div>
              <MultiPagePdfVisual />
              <p className="mt-2.5 text-center font-landing-mono text-[11px] text-muted">
                {BENTO_CONTENT.cards.multiPagePdf.hint}
              </p>
            </div>
          </BentoCard>

          {/* 3. Thống kê nhiều tháng: 5 cột */}
          <BentoCard delay={0.16} className="md:col-span-6 lg:col-span-5">
            <div>
              <p className="landing-eyebrow text-ledger">
                {BENTO_CONTENT.cards.monthlyStats.eyebrow}
              </p>
              <h3 className="landing-h3 mt-2 text-ink">
                {BENTO_CONTENT.cards.monthlyStats.title}
              </h3>
              <p className="landing-small mt-2 text-muted">
                {BENTO_CONTENT.cards.monthlyStats.description}
              </p>
            </div>
            <MonthlyStatsVisual reducedMotion={shouldReduceMotion} />
          </BentoCard>

          {/* 4. Đăng nhập máy nào cũng thấy dữ liệu: 4 cột */}
          <BentoCard delay={0.08} className="md:col-span-4 lg:col-span-4">
            <div>
              <p className="landing-eyebrow text-ledger">
                {BENTO_CONTENT.cards.browserStorage.eyebrow}
              </p>
              <h3 className="landing-h3 mt-2 text-ink">
                {BENTO_CONTENT.cards.browserStorage.title}
              </h3>
              <p className="landing-small mt-2 text-muted">
                {BENTO_CONTENT.cards.browserStorage.description}
              </p>
            </div>
            <BrowserStorageVisual />
          </BentoCard>

          {/* 5. Sao lưu Excel nhanh: 4 cột */}
          <BentoCard delay={0.16} className="md:col-span-4 lg:col-span-4">
            <div>
              <p className="landing-eyebrow text-ledger">
                {BENTO_CONTENT.cards.excelBackup.eyebrow}
              </p>
              <h3 className="landing-h3 mt-2 text-ink">
                {BENTO_CONTENT.cards.excelBackup.title}
              </h3>
              <p className="landing-small mt-2 text-muted">
                {BENTO_CONTENT.cards.excelBackup.description}
              </p>
            </div>
            <ExcelBackupVisual />
          </BentoCard>

          {/* 6. Trạng thái đối chiếu: 4 cột */}
          <BentoCard delay={0.24} className="md:col-span-4 lg:col-span-4">
            <div>
              <p className="landing-eyebrow text-ledger">
                {BENTO_CONTENT.cards.statusTags.eyebrow}
              </p>
              <h3 className="landing-h3 mt-2 text-ink">
                {BENTO_CONTENT.cards.statusTags.title}
              </h3>
              <p className="landing-small mt-2 text-muted">
                {BENTO_CONTENT.cards.statusTags.description}
              </p>
            </div>
            <SplitFlapStatusVisual reducedMotion={shouldReduceMotion} />
          </BentoCard>
        </div>
      </div>
    </section>
  );
}
