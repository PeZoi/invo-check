'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  FilePlus2,
  FileX2,
  Layers,
  Scale,
  UserCheck,
  UserX,
} from 'lucide-react';
import type { ReconciliationResult, ReconciliationStatus } from '@/types/reconciliation';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { formatCurrency } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

export type StatusFilter = 'ALL' | ReconciliationStatus;

interface ReconciliationStatsProps {
  result: ReconciliationResult;
  activeFilter: StatusFilter;
  onSelectFilter: (filter: StatusFilter) => void;
  hasOwnerColumn?: boolean;
  onRequestSelectOwner?: () => void;
  runKey?: string;
}

export function ReconciliationStats({
  result,
  activeFilter,
  onSelectFilter,
  hasOwnerColumn = true,
  onRequestSelectOwner,
  runKey = 'default',
}: ReconciliationStatsProps) {
  const prefersReduced = useReducedMotion();
  const { counts, myTotalAmount, excelOwnerTotalAmount } = result;
  const totalDiff = excelOwnerTotalAmount - myTotalAmount;
  const isOwnerChecked = hasOwnerColumn && result.selectedOwners.length > 0;

  const issueCount =
    counts.wrongOwner +
    counts.missingInExcel +
    counts.amountMismatch +
    counts.duplicateInExcel +
    counts.extraInExcel;
  const isPerfectMatch =
    isOwnerChecked && counts.totalMyInvoices > 0 && issueCount === 0 && totalDiff === 0;

  const cards: Array<{
    filter: StatusFilter;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    accentText: string;
    activeBorder: string;
    activeBg: string;
  }> = [
    {
      filter: 'ALL',
      label: 'Tất cả mục',
      count: result.items.length,
      icon: Layers,
      accentText: 'text-ink',
      activeBorder: 'border-ink',
      activeBg: 'bg-surface-subtle',
    },
    {
      filter: 'matched',
      label: 'Đã khớp',
      count: counts.matched,
      icon: CheckCircle2,
      accentText: 'text-ledger',
      activeBorder: 'border-ledger',
      activeBg: 'bg-ledger-soft',
    },
    {
      filter: 'wrong_owner',
      label: 'Nhầm người khác',
      count: counts.wrongOwner,
      icon: UserX,
      accentText: 'text-stamp',
      activeBorder: 'border-stamp',
      activeBg: 'bg-stamp-soft',
    },
    {
      filter: 'missing_in_excel',
      label: 'Thiếu trên Excel',
      count: counts.missingInExcel,
      icon: FileX2,
      accentText: 'text-rust',
      activeBorder: 'border-rust',
      activeBg: 'bg-rust-soft',
    },
    {
      filter: 'amount_mismatch',
      label: 'Lệch số tiền',
      count: counts.amountMismatch + counts.duplicateInExcel,
      icon: Scale,
      accentText: 'text-amber',
      activeBorder: 'border-amber',
      activeBg: 'bg-amber-soft',
    },
    {
      filter: 'extra_in_excel',
      label: 'Dư trên Excel',
      count: counts.extraInExcel,
      icon: FilePlus2,
      accentText: 'text-blue',
      activeBorder: 'border-blue',
      activeBg: 'bg-blue-soft',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Dải cân đối tổng tiền 2 bên — phong cách Bàn soát sổ + loé xanh một lần 500ms khi khớp 100% */}
      <div
        className={cn(
          'relative overflow-hidden rounded-[12px] bg-surface border p-5 shadow-[0_1px_2px_rgb(20_33_28/0.04)]',
          isPerfectMatch
            ? 'border-ledger-border border-t-4 border-t-ledger'
            : issueCount > 0
              ? 'border-line border-t-4 border-t-stamp'
              : 'border-line border-t-4 border-t-ink'
        )}
      >
        {isPerfectMatch && !prefersReduced && (
          <motion.div
            key={`flash-${runKey}`}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.55, 0] }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0 bg-ledger-soft"
          />
        )}

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <div className="text-[13px] text-muted">
              Tổng hoá đơn của bạn ({counts.totalMyInvoices} HĐ)
            </div>
            <div className="mt-1 app-kpi-num text-ink break-words">
              <RollingNumber value={myTotalAmount} formatter={formatCurrency} />
            </div>
          </div>

          <div className="md:border-l md:border-line md:pl-5">
            <div className="text-[13px] text-muted truncate">
              Ghi trên Excel ({result.selectedOwners.join(', ') || 'Chưa lọc tên KD'})
            </div>
            <div className="mt-1 app-kpi-num text-ink break-words">
              <RollingNumber value={excelOwnerTotalAmount} formatter={formatCurrency} />
            </div>
          </div>

          <div className="md:border-l md:border-line md:pl-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13px] text-muted">Chênh lệch tổng</div>
              <div
                className={cn(
                  'mt-1 app-kpi-num break-words',
                  totalDiff === 0
                    ? 'text-ledger'
                    : totalDiff < 0
                      ? 'text-stamp'
                      : 'text-blue'
                )}
              >
                <RollingNumber
                  value={totalDiff}
                  formatter={(n) => (n > 0 ? `+${formatCurrency(n)}` : formatCurrency(n))}
                />
              </div>
            </div>

            {isPerfectMatch && (
              <motion.span
                key={`matched-stamp-${runKey}`}
                initial={
                  prefersReduced
                    ? { opacity: 1, scale: 1, rotate: -3 }
                    : { opacity: 0, scale: 1.45, rotate: -10 }
                }
                animate={{ opacity: 1, scale: 1, rotate: -3 }}
                transition={{ duration: prefersReduced ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border-2 border-ledger bg-ledger-soft text-ledger text-[11px] font-bold tracking-wide uppercase"
              >
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                ĐÃ KHỚP
              </motion.span>
            )}
          </div>
        </div>
      </div>

      {/* 6 thẻ lọc trạng thái — mỗi trạng thái đủ màu, icon và chữ */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((card) => {
          const Icon = card.icon;

          // Lỗi 1 (Mục 2): Chưa chọn tên KD -> hiện "Chưa kiểm tra", viền nét đứt và nút "Chọn tên của bạn"
          if (card.filter === 'wrong_owner' && !isOwnerChecked) {
            return (
              <div
                key={card.filter}
                className="text-left p-4 rounded-[12px] border-2 border-dashed border-stamp/70 bg-stamp-soft/55 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stamp">
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                    <span className="truncate">{card.label}</span>
                  </div>
                  <div className="text-[15px] font-semibold text-stamp mt-1.5">
                    Chưa kiểm tra
                  </div>
                </div>
                {onRequestSelectOwner && (
                  <button
                    type="button"
                    onClick={onRequestSelectOwner}
                    className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 rounded-[8px] bg-stamp-solid hover:bg-stamp-hover text-[#FFFDF8] text-[12px] font-semibold transition-colors cursor-pointer w-full"
                  >
                    <UserCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                    <span>{hasOwnerColumn ? 'Chọn tên của bạn' : 'Chọn cột KD'}</span>
                  </button>
                )}
              </div>
            );
          }

          if (card.filter === 'extra_in_excel' && !isOwnerChecked) {
            return (
              <div
                key={card.filter}
                className="text-left p-4 rounded-[12px] border border-dashed border-line-strong bg-paper flex flex-col justify-between gap-1"
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
                  <span className="truncate">{card.label}</span>
                </div>
                <div className="text-[14px] font-semibold text-muted mt-1.5">Chưa kiểm tra</div>
                <div className="text-[11px] text-muted">Cần chọn tên KD</div>
              </div>
            );
          }

          const isActive = activeFilter === card.filter;
          return (
            <button
              key={card.filter}
              type="button"
              onClick={() => onSelectFilter(card.filter)}
              aria-pressed={isActive}
              className={cn(
                'text-left p-4 rounded-[12px] border transition-colors cursor-pointer flex flex-col justify-between',
                isActive
                  ? `${card.activeBg} ${card.activeBorder} ring-1 ring-inset ring-current/15`
                  : 'bg-surface border-line hover:border-line-strong hover:bg-paper'
              )}
            >
              <div className={cn('flex items-center gap-1.5 text-[12px] font-semibold', card.accentText)}>
                <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                <span className="truncate">{card.label}</span>
              </div>
              <div className={cn('app-kpi-num mt-2', card.accentText)}>
                {card.count}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
