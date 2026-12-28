'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Copy,
  FilePlus2,
  FileText,
  FileX2,
  Scale,
  Search,
  Table2,
  UserX,
  X,
} from 'lucide-react';
import type { ReconciliationItem, ReconciliationStatus } from '@/types/reconciliation';
import type { CrossSheetMatch } from '@/lib/excel/reader';
import { Button } from '@/components/ui/Button';
import { STATUS_LABELS } from '@/lib/excel/exporter';
import {
  formatAccountingMonth,
  formatCurrency,
  formatDateDisplay,
  normalizeVietnamese,
} from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import type { StatusFilter } from './ReconciliationStats';

interface ReconciliationRibbonProps {
  items: ReconciliationItem[];
  activeFilter: StatusFilter;
  /** Khoá nhận diện lượt đối chiếu để hiệu ứng sợi chỉ & con dấu đỏ chạy tối đa 1 lần mỗi lượt */
  runKey?: string;
  /** Kết quả quét hoá đơn "thiếu" ở các sheet khác trong workbook */
  crossSheetMatches?: Record<string, CrossSheetMatch[]>;
  crossSheetSearchedCount?: number;
  onJumpToSheet?: (sheetName: string) => void;
}

const PAGE_STEP = 60;
const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface StatusVisual {
  label: string;
  stroke: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  dashed: boolean;
}

const STATUS_VISUAL: Record<ReconciliationStatus, StatusVisual> = {
  matched: {
    label: STATUS_LABELS.matched,
    stroke: '#0F5C45',
    textClass: 'text-ledger',
    bgClass: 'bg-ledger-soft',
    borderClass: 'border-ledger-border',
    icon: CheckCircle2,
    dashed: false,
  },
  wrong_owner: {
    label: STATUS_LABELS.wrong_owner,
    stroke: '#B5341F',
    textClass: 'text-stamp',
    bgClass: 'bg-stamp-soft',
    borderClass: 'border-stamp-border',
    icon: UserX,
    dashed: true,
  },
  missing_in_excel: {
    label: STATUS_LABELS.missing_in_excel,
    stroke: '#A34B0B',
    textClass: 'text-rust',
    bgClass: 'bg-rust-soft',
    borderClass: 'border-rust-border',
    icon: FileX2,
    dashed: true,
  },
  amount_mismatch: {
    label: STATUS_LABELS.amount_mismatch,
    stroke: '#8A5700',
    textClass: 'text-amber',
    bgClass: 'bg-amber-soft',
    borderClass: 'border-amber-border',
    icon: Scale,
    dashed: true,
  },
  duplicate_in_excel: {
    label: STATUS_LABELS.duplicate_in_excel,
    stroke: '#8A5700',
    textClass: 'text-amber',
    bgClass: 'bg-amber-soft',
    borderClass: 'border-amber-border',
    icon: Copy,
    dashed: true,
  },
  extra_in_excel: {
    label: STATUS_LABELS.extra_in_excel,
    stroke: '#2447B3',
    textClass: 'text-blue',
    bgClass: 'bg-blue-soft',
    borderClass: 'border-blue-border',
    icon: FilePlus2,
    dashed: true,
  },
};

function RibbonRow({
  item,
  index,
  animateRun,
  shouldAnimateStamp,
  enableLayout,
  runKey,
  otherSheetHits,
  crossSheetSearchedCount,
  onJumpToSheet,
}: {
  item: ReconciliationItem;
  index: number;
  animateRun: boolean;
  shouldAnimateStamp: boolean;
  enableLayout: boolean;
  runKey: string;
  otherSheetHits?: CrossSheetMatch[];
  crossSheetSearchedCount?: number;
  onJumpToSheet?: (sheetName: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const skipMotion = Boolean(prefersReduced) || !animateRun;

  const visual = STATUS_VISUAL[item.status];
  const Icon = visual.icon;
  const isMatched = item.status === 'matched';
  const isWrongOwner = item.status === 'wrong_owner';
  const isMissing = item.status === 'missing_in_excel';
  const isExtra = item.status === 'extra_in_excel';
  const isAmountMismatch = item.status === 'amount_mismatch';

  // Stagger 60ms, tổng tối đa 1.2s (0.85s delay max + 0.35s duration = 1.2s)
  const lineDelay = skipMotion ? 0 : Math.min(index * 0.06, 0.85);
  const lineDuration = skipMotion ? 0 : 0.35;

  const diffText =
    item.amountDiff !== undefined && item.amountDiff !== 0
      ? item.amountDiff > 0
        ? `+${formatCurrency(item.amountDiff)}`
        : formatCurrency(item.amountDiff)
      : null;

  return (
    <motion.article
      layout={enableLayout && !prefersReduced ? 'position' : false}
      transition={{ duration: 0.28, ease: LEDGER_EASE }}
      className={cn(
        'rounded-[12px] border p-3.5 sm:p-4 transition-colors',
        isMatched
          ? 'bg-surface border-line'
          : isWrongOwner
            ? 'bg-surface border-stamp-border'
            : isMissing
              ? 'bg-surface border-rust-border'
              : isExtra
                ? 'bg-surface border-blue-border'
                : 'bg-surface border-amber-border'
      )}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)] gap-3 lg:gap-0 items-center">
        {/* VẾ TRÁI: Hoá đơn PDF của bạn */}
        <div className="min-w-0">
          {item.invoice ? (
            <div className="rounded-[10px] border border-line bg-paper/55 px-3.5 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.85} />
                    <span className="font-mono tabular-nums text-[14px] font-semibold text-ink">
                      #{item.invoice.invoiceNumber}
                    </span>
                    {item.invoice.invoiceSymbol && (
                      <span className="font-mono text-[11px] text-muted">
                        · {item.invoice.invoiceSymbol}
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[14px] font-medium text-ink truncate mt-1"
                    title={item.invoice.buyerName}
                  >
                    {item.invoice.buyerName || 'Chưa rõ người mua'}
                  </div>
                  <div className="text-[12px] text-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      Ngày HĐ:{' '}
                      <span className="font-mono">
                        {item.invoice.invoiceDate
                          ? formatDateDisplay(item.invoice.invoiceDate)
                          : '—'}
                      </span>
                    </span>
                    <span className="truncate max-w-[180px]" title={item.invoice.sourceFileName}>
                      · {item.invoice.sourceFileName}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[11px] text-muted">Tiền PDF</div>
                  <div className="font-mono tabular-nums text-[14px] font-semibold text-ink mt-0.5">
                    {item.expectedAmount !== undefined
                      ? formatCurrency(item.expectedAmount)
                      : formatCurrency(item.invoice.totalAmount)}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[10px] border-2 border-dashed border-blue/45 bg-blue-soft/35 px-3.5 py-3.5 flex items-center gap-2.5 text-[13px] text-blue">
              <FilePlus2 className="w-4 h-4 shrink-0" strokeWidth={1.85} />
              <div className="min-w-0">
                <div className="font-semibold">Chưa có hoá đơn PDF</div>
                <div className="text-[12px] text-blue/80 truncate">
                  Số #{item.invoiceNumberDisplay} chưa tải lên sổ cá nhân
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SỢI CHỈ NỐI Ở GIỮA */}
        <div className="flex flex-col items-center justify-center px-1 lg:px-2 py-0.5">
          {/* SVG sợi chỉ desktop: vẽ trái -> phải 350ms, stagger 60ms, lệch nảy spring 400/18 */}
          <div className="hidden lg:flex items-center w-full relative h-12">
            <svg
              key={`${runKey}-${item.key}`}
              viewBox="0 0 200 40"
              className="w-full h-10 overflow-visible"
              aria-hidden="true"
            >
              {isMatched ? (
                <>
                  <circle cx="4" cy="20" r="3.5" fill={visual.stroke} />
                  <motion.line
                    x1="8"
                    y1="20"
                    x2="192"
                    y2="20"
                    stroke={visual.stroke}
                    strokeWidth="2"
                    initial={skipMotion ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: lineDuration, delay: lineDelay, ease: LEDGER_EASE }}
                  />
                  <circle cx="196" cy="20" r="3.5" fill={visual.stroke} />
                </>
              ) : isMissing ? (
                <>
                  <circle cx="4" cy="20" r="3.5" fill={visual.stroke} />
                  <motion.line
                    x1="8"
                    y1="20"
                    x2="132"
                    y2="20"
                    stroke={visual.stroke}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    initial={skipMotion ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: lineDuration, delay: lineDelay, ease: LEDGER_EASE }}
                  />
                  <line
                    x1="138"
                    y1="13"
                    x2="148"
                    y2="27"
                    stroke={visual.stroke}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <line
                    x1="148"
                    y1="13"
                    x2="138"
                    y2="27"
                    stroke={visual.stroke}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </>
              ) : isExtra ? (
                <>
                  <motion.line
                    x1="68"
                    y1="20"
                    x2="192"
                    y2="20"
                    stroke={visual.stroke}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    initial={skipMotion ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: lineDuration, delay: lineDelay, ease: LEDGER_EASE }}
                  />
                  <circle cx="196" cy="20" r="3.5" fill={visual.stroke} />
                </>
              ) : (
                /* Sợi đứt, hai đầu nảy lại (spring 400/18) */
                <>
                  <motion.g
                    initial={skipMotion ? { x: 0 } : { x: 8 }}
                    animate={{ x: 0 }}
                    transition={{
                      type: 'spring',
                      stiffness: 400,
                      damping: 18,
                      delay: skipMotion ? 0 : lineDelay + 0.14,
                    }}
                  >
                    <circle cx="4" cy="20" r="3.5" fill={visual.stroke} />
                    <motion.line
                      x1="8"
                      y1="20"
                      x2="76"
                      y2="20"
                      stroke={visual.stroke}
                      strokeWidth="2"
                      strokeDasharray="4 3"
                      initial={skipMotion ? { pathLength: 1 } : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: lineDuration, delay: lineDelay, ease: LEDGER_EASE }}
                    />
                  </motion.g>
                  <motion.g
                    initial={skipMotion ? { x: 0 } : { x: -8 }}
                    animate={{ x: 0 }}
                    transition={{
                      type: 'spring',
                      stiffness: 400,
                      damping: 18,
                      delay: skipMotion ? 0 : lineDelay + 0.14,
                    }}
                  >
                    <motion.line
                      x1="124"
                      y1="20"
                      x2="192"
                      y2="20"
                      stroke={visual.stroke}
                      strokeWidth="2"
                      strokeDasharray="4 3"
                      initial={skipMotion ? { pathLength: 1 } : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: lineDuration, delay: lineDelay, ease: LEDGER_EASE }}
                    />
                    <circle cx="196" cy="20" r="3.5" fill={visual.stroke} />
                  </motion.g>
                </>
              )}
            </svg>

            {/* Nhãn chính giữa sợi chỉ */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {isWrongOwner ? (
                <motion.span
                  key={`${runKey}-stamp-${item.key}`}
                  initial={
                    shouldAnimateStamp && !prefersReduced
                      ? { opacity: 0, scale: 1.6, rotate: -14 }
                      : { opacity: 1, scale: 1, rotate: -6 }
                  }
                  animate={{ opacity: 1, scale: 1, rotate: -6 }}
                  transition={
                    shouldAnimateStamp && !prefersReduced
                      ? {
                          type: 'spring',
                          stiffness: 420,
                          damping: 22,
                          delay: lineDelay + 0.15,
                        }
                      : { duration: 0 }
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border-2 border-stamp bg-stamp-soft text-stamp text-[11px] font-bold tracking-wide uppercase shadow-[0_2px_8px_rgb(181_52_31/0.16)]"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                  <span>Nhầm người</span>
                </motion.span>
              ) : isAmountMismatch && diffText ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-amber-border bg-amber-soft text-amber font-mono tabular-nums text-[12px] font-semibold">
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>{diffText}</span>
                </span>
              ) : (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[12px] font-semibold',
                    visual.bgClass,
                    visual.borderClass,
                    visual.textClass
                  )}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>{visual.label}</span>
                </span>
              )}
            </div>
          </div>

          {/* Thanh nối gọn cho mobile (< lg) */}
          <div className="flex lg:hidden items-center gap-2 w-full">
            <span
              className={cn(
                'flex-1 h-0 border-t-2',
                visual.dashed ? 'border-dashed' : 'border-solid'
              )}
              style={{ borderColor: visual.stroke }}
              aria-hidden="true"
            />
            <span
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[12px] font-semibold shrink-0',
                visual.bgClass,
                visual.borderClass,
                visual.textClass
              )}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>
                {isAmountMismatch && diffText ? `Lệch ${diffText}` : visual.label}
              </span>
            </span>
            <span
              className={cn(
                'flex-1 h-0 border-t-2',
                visual.dashed ? 'border-dashed' : 'border-solid'
              )}
              style={{ borderColor: visual.stroke }}
              aria-hidden="true"
            />
          </div>
        </div>

        {/* VẾ PHẢI: Dòng Excel kế toán */}
        <div className="min-w-0">
          {item.excelRow ? (
            <div
              className={cn(
                'rounded-[10px] border px-3.5 py-3',
                isWrongOwner
                  ? 'border-stamp-border bg-stamp-soft/40'
                  : isAmountMismatch
                    ? 'border-amber-border bg-amber-soft/35'
                    : 'border-line bg-paper/55'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Table2 className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.85} />
                    <span className="font-mono tabular-nums text-[12px] font-semibold text-ink">
                      Dòng #{item.excelRow.excelRowNumber}
                    </span>
                    <span className="font-mono text-[12px] text-muted">
                      · HĐ {item.excelRow.invoiceNumberRaw}
                    </span>
                  </div>
                  <div
                    className="text-[14px] font-medium text-ink truncate mt-1"
                    title={item.excelRow.customer || undefined}
                  >
                    {item.excelRow.customer || '—'}
                  </div>
                  <div className="text-[12px] text-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      KD:{' '}
                      <strong
                        className={cn(
                          'font-semibold',
                          isWrongOwner ? 'text-stamp' : 'text-ink'
                        )}
                      >
                        {item.excelRow.owner || '(Trống)'}
                      </strong>
                    </span>
                    {item.excelRow.secondaryOwner && (
                      <span>· PT: {item.excelRow.secondaryOwner}</span>
                    )}
                    {item.duplicateExcelRows && item.duplicateExcelRows.length > 1 && (
                      <span className="text-amber font-medium">
                        · Lặp tại dòng{' '}
                        {item.duplicateExcelRows.map((r) => `#${r.excelRowNumber}`).join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[11px] text-muted">Tiền Excel</div>
                  <div
                    className={cn(
                      'font-mono tabular-nums text-[14px] font-semibold mt-0.5',
                      isAmountMismatch ? 'text-amber' : 'text-ink'
                    )}
                  >
                    {item.actualExcelAmount !== undefined
                      ? formatCurrency(item.actualExcelAmount)
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[10px] border-2 border-dashed border-rust/50 bg-rust-soft/40 px-3.5 py-3.5 flex items-center gap-2.5 text-[13px] text-rust">
              <FileX2 className="w-4 h-4 shrink-0" strokeWidth={1.85} />
              <div className="min-w-0">
                <div className="font-semibold">Thiếu trên sheet Excel</div>
                <div className="text-[12px] text-rust/85 truncate">
                  Không tìm thấy số #{item.invoiceNumberDisplay} trong sheet kế toán
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ghi chú giải thích ngắn cho các dòng sai lệch */}
      {!isMatched && (
        <div className="mt-2.5 pt-2 border-t border-line/70 space-y-2">
          <p className="text-[13px] text-muted leading-relaxed">{item.reason}</p>

          {/* Kết quả tìm hoá đơn "thiếu" ở các sheet khác */}
          {isMissing && otherSheetHits && otherSheetHits.length > 0 && (
            <div className="rounded-[8px] border border-blue-border bg-blue-soft/60 px-3 py-2.5 space-y-1.5 text-[12px] text-blue">
              <div className="font-semibold">
                Tìm thấy ở sheet khác (có thể kế toán ghi trễ / nhầm tháng):
              </div>
              {otherSheetHits.map((hit, hitIdx) => (
                <div
                  key={`${hit.sheetName}-${hit.excelRowNumber}-${hitIdx}`}
                  className="flex flex-wrap items-center justify-between gap-2 text-ink"
                >
                  <span>
                    Sheet <strong className="font-mono text-blue">{hit.sheetName}</strong>
                    {hit.sheetMonth ? ` (${formatAccountingMonth(hit.sheetMonth)})` : ''} · Dòng{' '}
                    <span className="font-mono">#{hit.excelRowNumber}</span>
                    {hit.owner ? (
                      <>
                        {' '}
                        · KD: <strong>{hit.owner}</strong>
                      </>
                    ) : null}
                    {hit.afterVatAmount !== null ? (
                      <>
                        {' '}
                        ·{' '}
                        <span className="font-mono">{formatCurrency(hit.afterVatAmount)}</span>
                      </>
                    ) : null}
                  </span>
                  {onJumpToSheet && (
                    <button
                      type="button"
                      onClick={() => onJumpToSheet(hit.sheetName)}
                      className="font-semibold text-blue hover:underline cursor-pointer shrink-0"
                    >
                      Mở sheet {hit.sheetName}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {isMissing &&
            crossSheetSearchedCount !== undefined &&
            crossSheetSearchedCount > 0 &&
            (!otherSheetHits || otherSheetHits.length === 0) && (
              <p className="text-[12px] text-rust">
                Đã quét thêm <span className="font-mono">{crossSheetSearchedCount}</span> sheet khác
                trong file Excel nhưng không tìm thấy — khả năng kế toán chưa nhập hoá đơn này.
              </p>
            )}
        </div>
      )}
    </motion.article>
  );
}

export function ReconciliationRibbon({
  items,
  activeFilter,
  runKey = 'default',
  crossSheetMatches,
  crossSheetSearchedCount,
  onJumpToSheet,
}: ReconciliationRibbonProps) {
  const [query, setQuery] = useState('');
  const [issueLimit, setIssueLimit] = useState(PAGE_STEP);
  const [matchedLimit, setMatchedLimit] = useState(PAGE_STEP);
  // Bấm tương tác là bỏ qua ngay animation sợi chỉ đang chạy (không chặn thao tác)
  const [skipAnim, setSkipAnim] = useState(false);

  useEffect(() => {
    setSkipAnim(false);
  }, [runKey]);

  const filtered = useMemo(() => {
    const q = normalizeVietnamese(query);
    return items.filter((item) => {
      if (activeFilter !== 'ALL') {
        if (activeFilter === 'amount_mismatch') {
          if (item.status !== 'amount_mismatch' && item.status !== 'duplicate_in_excel') {
            return false;
          }
        } else if (item.status !== activeFilter) {
          return false;
        }
      }

      if (!q) return true;
      const hay = normalizeVietnamese(
        `${item.invoiceNumberDisplay} ${item.invoice?.buyerName || ''} ${item.excelRow?.customer || ''} ${item.excelRow?.owner || ''} ${item.reason}`
      );
      return hay.includes(q);
    });
  }, [items, activeFilter, query]);

  const { issueItems, matchedItems } = useMemo(() => {
    const issues: ReconciliationItem[] = [];
    const matched: ReconciliationItem[] = [];
    for (const item of filtered) {
      if (item.status === 'matched') matched.push(item);
      else issues.push(item);
    }
    return { issueItems: issues, matchedItems: matched };
  }, [filtered]);

  // Chỉ animate con dấu đỏ tối đa 1 lần mỗi lượt đối chiếu (trên dòng wrong_owner đầu tiên)
  const firstWrongOwnerKey = useMemo(
    () => issueItems.find((i) => i.status === 'wrong_owner')?.key ?? null,
    [issueItems]
  );

  // Giữ bảng 1.000 dòng mượt 60fps: chỉ bật layout animation khi số dòng đang hiển thị <= 60
  const enableLayoutAnim = issueItems.slice(0, issueLimit).length <= 60;

  return (
    <div className="space-y-4" onPointerDown={() => setSkipAnim(true)}>
      {/* Thanh tìm kiếm & chú dẫn 2 vế */}
      <div className="bg-surface border border-line rounded-[12px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.8}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSkipAnim(true);
            }}
            placeholder="Tìm số hoá đơn, khách hàng, tên KD..."
            aria-label="Tìm trong kết quả đối chiếu"
            className="w-full h-10 sm:h-9 pl-9 pr-8 rounded-[8px] border border-line-strong bg-paper text-[14px] text-ink placeholder:text-muted/65 focus:bg-surface focus:outline-none focus:border-ledger"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xoá từ khoá"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
          <span>
            <strong className="font-mono text-ink">{issueItems.length}</strong> cần xử lý ·{' '}
            <strong className="font-mono text-ledger">{matchedItems.length}</strong> đã khớp
          </span>
        </div>
      </div>

      {/* Tiêu đề 2 vế trên desktop */}
      {filtered.length > 0 && (
        <div className="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)] px-4 app-col-head">
          <span>Hoá đơn PDF của bạn</span>
          <span className="text-center">Sợi đối chiếu</span>
          <span>Dòng trên Excel kế toán</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-surface border border-line rounded-[12px] py-12 px-5 text-center text-[14px] text-muted">
          Không có mục nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Các dòng sai lệch luôn xếp lên đầu */}
          {issueItems.length > 0 && (
            <section aria-label="Các hoá đơn có sai lệch" className="space-y-2.5">
              {issueItems.slice(0, issueLimit).map((item, idx) => (
                <RibbonRow
                  key={item.key}
                  item={item}
                  index={idx}
                  animateRun={!skipAnim}
                  shouldAnimateStamp={!skipAnim && item.key === firstWrongOwnerKey}
                  enableLayout={enableLayoutAnim}
                  runKey={runKey}
                  otherSheetHits={
                    item.status === 'missing_in_excel' && crossSheetMatches
                      ? crossSheetMatches[item.normalizedInvoiceNo]
                      : undefined
                  }
                  crossSheetSearchedCount={crossSheetSearchedCount}
                  onJumpToSheet={onJumpToSheet}
                />
              ))}

              {issueItems.length > issueLimit && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIssueLimit((n) => n + PAGE_STEP)}
                  >
                    Hiển thị thêm {Math.min(PAGE_STEP, issueItems.length - issueLimit)} dòng lỗi
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIssueLimit(issueItems.length)}
                  >
                    Hiện tất cả ({issueItems.length})
                  </Button>
                </div>
              )}
            </section>
          )}

          {/* 2. Dòng đã khớp luôn hiển thị ngay bên dưới (không thu gọn) */}
          {matchedItems.length > 0 && (
            <section aria-label="Các hoá đơn đã khớp" className="space-y-2.5">
              {issueItems.length > 0 && (
                <div className="px-4 py-2.5 rounded-[10px] border border-ledger-border bg-ledger-soft/65 text-ledger flex items-center gap-2 text-[13px] font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} />
                  <span>
                    Đã khớp (<span className="font-mono tabular-nums">{matchedItems.length}</span>{' '}
                    hoá đơn)
                  </span>
                </div>
              )}

              <div className="space-y-2.5">
                {matchedItems.slice(0, matchedLimit).map((item, idx) => (
                  <RibbonRow
                    key={item.key}
                    item={item}
                    index={idx}
                    animateRun={!skipAnim}
                    shouldAnimateStamp={false}
                    enableLayout={false}
                    runKey={runKey}
                  />
                ))}

                {matchedItems.length > matchedLimit && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setMatchedLimit((n) => n + PAGE_STEP)}
                    >
                      Hiển thị thêm {Math.min(PAGE_STEP, matchedItems.length - matchedLimit)} dòng
                      khớp
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setMatchedLimit(matchedItems.length)}
                    >
                      Hiện tất cả ({matchedItems.length})
                    </Button>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
