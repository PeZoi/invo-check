'use client';

import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, FileText, UploadCloud } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useInView,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  HOW_IT_WORKS_CONTENT,
  LEDGER_EASE,
  SAMPLE_INVOICE_ROWS,
} from '@/lib/landing-content';
import { StatusBadge } from '@/components/landing/StatusBadge';
import { RevealOnScroll } from '@/components/landing/RevealOnScroll';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';
import { cn } from '@/lib/utils/cn';

const EXCEL_SHEETS = ['Tháng 10', 'Tháng 11', 'Tháng 12', 'Tổng hợp KD'] as const;

/** Bước 1: Các trang PDF tách ra xoè như quạt */
function StepPdfFanIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const pages = [
    { label: 'Trang 1', code: 'HD-001', amount: '12.500.000đ', rotate: -10, x: -34, y: 10 },
    { label: 'Trang 2', code: 'HD-002', amount: '8.200.000đ', rotate: 0, x: 0, y: 0 },
    { label: 'Trang 3', code: 'HD-003', amount: '5.400.000đ', rotate: 10, x: 34, y: 12 },
  ];

  return (
    <div className="flex flex-col items-center justify-between gap-5 overflow-hidden">
      <div className="flex w-full items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <UploadCloud className="h-4 w-4 shrink-0 text-ledger" strokeWidth={2} aria-hidden="true" />
          <span className="truncate font-landing-mono text-xs font-medium text-ink">
            hoa-don-gop-nhieu-trang.pdf
          </span>
        </div>
        <span className="shrink-0 rounded-[6px] border border-line bg-paper px-2 py-0.5 font-landing-mono text-[11px] text-muted">
          Tách 3 trang
        </span>
      </div>

      {/* Quạt 3 tờ hoá đơn */}
      <div className="relative flex h-[200px] w-full items-center justify-center sm:h-[245px]">
        {pages.map((page, index) => (
          <motion.div
            key={page.label}
            initial={
              reducedMotion
                ? { x: page.x, y: page.y, rotate: page.rotate, opacity: 1 }
                : { x: 0, y: 18, rotate: 0, opacity: 0.2 }
            }
            animate={{ x: page.x, y: page.y, rotate: page.rotate, opacity: 1 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : {
                    duration: 0.65,
                    delay: 0.1 + index * 0.09,
                    ease: LEDGER_EASE,
                  }
            }
            style={{ zIndex: index === 1 ? 3 : index === 2 ? 2 : 1 }}
            className="absolute w-[124px] rounded-[12px] border border-line bg-surface p-3 shadow-[0_12px_28px_-14px_rgb(20_33_28/0.22)] sm:w-[170px] sm:p-4"
          >
            <div className="flex items-center justify-between border-b border-line pb-2">
              <span className="inline-flex items-center gap-1 font-landing-mono text-[10px] font-medium uppercase text-stamp">
                <FileText className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                {page.label}
              </span>
              <span className="font-landing-mono text-[10px] text-muted">{page.code}</span>
            </div>
            <div className="mt-3 space-y-2">
              <div className="h-2 w-4/5 rounded-full bg-paper" />
              <div className="h-2 w-3/5 rounded-full bg-paper" />
              <div className="h-px w-full bg-line my-2.5" />
              <div className="flex items-center justify-between pt-1">
                <span className="font-landing-mono text-[10px] text-muted">Cộng</span>
                <span className="font-landing-mono text-xs font-medium text-ink tabular-nums">
                  {page.amount}
                </span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <p className="w-full rounded-[10px] border border-dashed border-ledger/35 bg-ledger-soft/45 px-3.5 py-2.5 text-center font-landing-mono text-xs text-ledger">
        Mỗi trang tách thành một dòng hoá đơn để rà trước khi lưu
      </p>
    </div>
  );
}

/** Bước 2: Các tab sheet Excel lần lượt sáng lên */
function StepExcelSheetsIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const [activeSheetIdx, setActiveSheetIdx] = useState(2);

  useEffect(() => {
    if (reducedMotion) {
      setActiveSheetIdx(2);
      return;
    }

    const timer = setInterval(() => {
      setActiveSheetIdx((prev) => (prev + 1) % EXCEL_SHEETS.length);
    }, 1150);

    return () => clearInterval(timer);
  }, [reducedMotion]);

  return (
    <div className="flex flex-col justify-between gap-5">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-ledger" strokeWidth={2} aria-hidden="true" />
          <span className="font-landing-mono text-xs font-medium text-ink">
            bang-ke-ke-toan.xlsx
          </span>
        </div>
        <span className="rounded-[6px] border border-ledger/20 bg-ledger-soft px-2 py-0.5 font-landing-mono text-[11px] text-ledger">
          4 sheet
        </span>
      </div>

      {/* Lưới mô phỏng bảng Excel đang đọc */}
      <div className="overflow-hidden rounded-[12px] border border-line bg-paper/45">
        <div className="grid grid-cols-3 border-b border-line bg-paper px-3.5 py-2 font-landing-mono text-[11px] font-medium text-muted">
          <span>Số hoá đơn</span>
          <span>Người bán</span>
          <span className="text-right">Thành tiền</span>
        </div>
        <div className="divide-y divide-line bg-surface">
          {[
            { code: 'HD-001', owner: 'An', amount: '12.500.000đ' },
            { code: 'HD-002', owner: 'Bình', amount: '8.020.000đ' },
            { code: 'HD-003', owner: 'Minh', amount: '5.400.000đ' },
          ].map((item) => (
            <div
              key={item.code}
              className="grid grid-cols-3 px-3.5 py-2.5 font-landing-mono text-xs text-ink tabular-nums"
            >
              <span className="font-medium">{item.code}</span>
              <span className="text-muted">{item.owner}</span>
              <span className="text-right">{item.amount}</span>
            </div>
          ))}
        </div>

        {/* Hàng tab sheet Excel lần lượt sáng lên */}
        <div className="flex flex-wrap gap-1.5 border-t border-line bg-paper/85 p-2.5">
          {EXCEL_SHEETS.map((sheetName, idx) => {
            const isHighlighted = idx === activeSheetIdx;
            return (
              <div
                key={sheetName}
                className={cn(
                  'relative rounded-[6px] border px-2.5 py-1.5 font-landing-mono text-[11px] font-medium transition-colors duration-200',
                  isHighlighted
                    ? 'border-ledger bg-ledger text-surface'
                    : 'border-line bg-surface text-muted'
                )}
              >
                {sheetName}
              </div>
            );
          })}
        </div>
      </div>

      <p className="font-landing-mono text-xs text-muted">
        Đang đối chiếu sheet:{' '}
        <span className="font-medium text-ledger">{EXCEL_SHEETS[activeSheetIdx]}</span>
      </p>
    </div>
  );
}

/** Bước 3: Dòng lỗi được tô nền và đẩy lên đầu */
function StepErrorsTopIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const [sortedErrorsFirst, setSortedErrorsFirst] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setSortedErrorsFirst(true);
      return;
    }

    setSortedErrorsFirst(false);
    const timer = setTimeout(() => {
      setSortedErrorsFirst(true);
    }, 650);

    return () => clearTimeout(timer);
  }, [reducedMotion]);

  const rows = sortedErrorsFirst
    ? [
        SAMPLE_INVOICE_ROWS[3], // Thiếu
        SAMPLE_INVOICE_ROWS[1], // Lệch 180.000đ
        SAMPLE_INVOICE_ROWS[2], // Nhầm người
        SAMPLE_INVOICE_ROWS[0], // Khớp xuống cuối
      ]
    : [...SAMPLE_INVOICE_ROWS];

  return (
    <div className="flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <span className="font-landing-mono text-xs font-medium text-ink">
          KẾT QUẢ ĐỐI CHIẾU · ƯU TIÊN DÒNG LỖI
        </span>
        <span className="rounded-[6px] border border-stamp/25 bg-[#FBEAE7] px-2 py-0.5 font-landing-mono text-[11px] font-medium text-stamp">
          3 dòng cần xử lý
        </span>
      </div>

      <div className="space-y-2">
        {rows.map((row) => {
          const isError = row.status !== 'matched';
          return (
            <motion.div
              key={row.id}
              layout={!reducedMotion}
              transition={{ duration: 0.45, ease: LEDGER_EASE }}
              className={cn(
                'flex items-center justify-between gap-2 rounded-[10px] border px-3.5 py-2.5',
                row.status === 'missing'
                  ? 'border-stamp/25 bg-[#FBEAE7]/85'
                  : isError
                    ? 'border-amber/25 bg-amber-soft/75'
                    : 'border-line bg-surface opacity-75'
              )}
            >
              <div className="min-w-0">
                <span className="block font-landing-mono text-xs font-medium text-ink">
                  {row.invoiceLabel}
                </span>
                <span className="font-landing-mono text-[11px] text-muted tabular-nums">
                  {row.invoiceAmountText} · Excel: {row.excelText}
                </span>
              </div>
              <StatusBadge status={row.status} label={row.resultLabel} compact />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function StepIllustration({
  stepIndex,
  reducedMotion,
}: {
  stepIndex: number;
  reducedMotion: boolean;
}) {
  if (stepIndex === 0) {
    return <StepPdfFanIllustration reducedMotion={reducedMotion} />;
  }
  if (stepIndex === 1) {
    return <StepExcelSheetsIllustration reducedMotion={reducedMotion} />;
  }
  return <StepErrorsTopIllustration reducedMotion={reducedMotion} />;
}

interface StepTriggerCardProps {
  stepIndex: number;
  number: string;
  title: string;
  description: string;
  detail: string;
  isActive: boolean;
  onActivate: (index: number) => void;
  reducedMotion: boolean;
}

function StepTriggerCard({
  stepIndex,
  number,
  title,
  description,
  detail,
  isActive,
  onActivate,
  reducedMotion,
}: StepTriggerCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inCenter = useInView(ref, { margin: '-40% 0px -40% 0px' });

  useEffect(() => {
    if (inCenter) {
      onActivate(stepIndex);
    }
  }, [inCenter, onActivate, stepIndex]);

  return (
    <div ref={ref} className="relative pl-14 sm:pl-16 lg:min-h-[260px]">
      {/* Điểm nút trên đường kẻ SVG (vùng chạm tối thiểu 44x44px) */}
      <button
        type="button"
        onClick={() => onActivate(stepIndex)}
        aria-pressed={isActive}
        aria-label={`Xem minh hoạ bước ${number}: ${title}`}
        className={cn(
          'absolute left-0 top-1 flex h-11 w-11 items-center justify-center rounded-full border-2 bg-surface font-landing-mono text-xs font-medium transition-colors duration-200 cursor-pointer',
          isActive
            ? 'border-ledger bg-ledger text-surface'
            : 'border-line text-muted hover:border-ledger hover:text-ledger'
        )}
      >
        {number}
      </button>

      <div
        className={cn(
          'rounded-[16px] border p-4 transition-colors duration-200 sm:p-7',
          isActive
            ? 'border-ledger bg-surface shadow-[var(--shadow-ledger)]'
            : 'border-line bg-surface/85'
        )}
      >
        <div className="flex items-baseline justify-between gap-4">
          <span
            className={cn(
              'landing-big-mono leading-none transition-colors duration-200',
              isActive ? 'text-ledger' : 'text-muted'
            )}
          >
            {number}
          </span>
          <span className="font-landing-mono text-[11px] uppercase tracking-[0.1em] text-muted">
            Bước {stepIndex + 1} / 3
          </span>
        </div>

        <h3 className="landing-h3 mt-4 text-ink">{title}</h3>
        <p className="landing-body mt-2.5 text-muted">{description}</p>
        <p className="mt-4 border-t border-line pt-3 font-landing-mono text-xs text-ledger">
          {detail}
        </p>

        {/* Trên mobile (< lg): bỏ sticky, hiển thị minh hoạ trực tiếp ngay dưới mỗi bước */}
        <div className="mt-6 rounded-[16px] border border-line bg-paper/55 p-4 lg:hidden">
          <StepIllustration stepIndex={stepIndex} reducedMotion={reducedMotion} />
        </div>
      </div>
    </div>
  );
}

export function HowItWorksSection() {
  const [activeStep, setActiveStep] = useState(0);
  const stepsContainerRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useSafeReducedMotion();

  const { scrollYProgress } = useScroll({
    target: stepsContainerRef,
    offset: ['start 65%', 'end 60%'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <section
      id="cach-hoat-dong"
      aria-labelledby="how-it-works-heading"
      className="landing-section-space scroll-mt-16 border-b border-line bg-paper md:scroll-mt-[72px]"
    >
      <div className="landing-container">
        <RevealOnScroll className="max-w-[62ch]">
          <div className="inline-flex items-center gap-2.5">
            <span aria-hidden="true" className="h-[2px] w-6 bg-ledger" />
            <p className="landing-eyebrow text-ledger">
              {HOW_IT_WORKS_CONTENT.eyebrow}
            </p>
          </div>
          <h2 id="how-it-works-heading" className="landing-h2 mt-4 text-ink">
            {HOW_IT_WORKS_CONTENT.title}
          </h2>
        </RevealOnScroll>

        <div className="mt-12 grid grid-cols-1 items-start gap-10 lg:mt-16 lg:grid-cols-12 lg:gap-10">
          {/* Cột trái Sticky trên desktop: Minh hoạ đổi theo bước đang đọc */}
          <div className="hidden lg:sticky lg:top-24 lg:col-span-6 lg:block">
            <div className="overflow-hidden rounded-[20px] border border-line bg-surface p-7 shadow-[var(--shadow-ledger)]">
              <div className="mb-5 flex items-center justify-between border-b border-line pb-3">
                <span className="font-landing-mono text-xs font-medium uppercase tracking-[0.1em] text-muted">
                  Minh hoạ bước 0{activeStep + 1}
                </span>
                <div className="flex items-center gap-1.5">
                  {HOW_IT_WORKS_CONTENT.steps.map((step, idx) => (
                    <button
                      key={step.number}
                      type="button"
                      onClick={() => setActiveStep(idx)}
                      aria-pressed={activeStep === idx}
                      aria-label={`Chuyển sang minh hoạ bước ${step.number}`}
                      className={cn(
                        'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] px-2.5 font-landing-mono text-xs font-medium transition-colors duration-150 cursor-pointer',
                        activeStep === idx
                          ? 'bg-ledger text-surface'
                          : 'bg-paper text-muted hover:text-ink'
                      )}
                    >
                      {step.number}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-[350px]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`step-visual-${activeStep}`}
                    initial={
                      shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -12 }
                    }
                    transition={{ duration: 0.3, ease: LEDGER_EASE }}
                  >
                    <StepIllustration
                      stepIndex={activeStep}
                      reducedMotion={shouldReduceMotion}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Cột phải: 3 bước nối bằng đường kẻ SVG tự vẽ theo tiến độ cuộn */}
          <div ref={stepsContainerRef} className="relative lg:col-span-6">
            {/* Đường kẻ SVG dọc nối giữa 01 -> 02 -> 03 */}
            <svg
              aria-hidden="true"
              viewBox="0 0 4 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-10 left-[20px] top-6 h-[calc(100%-4rem)] w-1"
            >
              <line
                x1="2"
                y1="0"
                x2="2"
                y2="100"
                stroke="#DCD8CC"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              <motion.path
                d="M 2 0 L 2 100"
                stroke="#0F5C45"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
                style={{
                  pathLength: shouldReduceMotion ? 1 : smoothProgress,
                }}
              />
            </svg>

            <div className="space-y-8 lg:space-y-12">
              {HOW_IT_WORKS_CONTENT.steps.map((step, index) => (
                <StepTriggerCard
                  key={step.number}
                  stepIndex={index}
                  number={step.number}
                  title={step.title}
                  description={step.description}
                  detail={step.detail}
                  isActive={activeStep === index}
                  onActivate={setActiveStep}
                  reducedMotion={shouldReduceMotion}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
