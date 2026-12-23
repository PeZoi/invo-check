'use client';

import React from 'react';
import type { ReconciliationResult, ReconciliationStatus } from '@/types/reconciliation';
import { formatCurrency } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

export type StatusFilter = 'ALL' | ReconciliationStatus;

interface ReconciliationStatsProps {
  result: ReconciliationResult;
  activeFilter: StatusFilter;
  onSelectFilter: (filter: StatusFilter) => void;
}

export function ReconciliationStats({
  result,
  activeFilter,
  onSelectFilter,
}: ReconciliationStatsProps) {
  const { counts, myTotalAmount, excelOwnerTotalAmount } = result;
  const totalDiff = excelOwnerTotalAmount - myTotalAmount;

  const cards: Array<{
    filter: StatusFilter;
    label: string;
    count: number;
    accentText: string;
    activeBorder: string;
    activeBg: string;
  }> = [
    {
      filter: 'ALL',
      label: 'Tất cả mục kiểm tra',
      count: result.items.length,
      accentText: 'text-slate-900',
      activeBorder: 'border-[#0F3D5E]',
      activeBg: 'bg-[#EDF4F8]',
    },
    {
      filter: 'matched',
      label: 'Đã khớp',
      count: counts.matched,
      accentText: 'text-[#047857]',
      activeBorder: 'border-[#059669]',
      activeBg: 'bg-[#ECFDF5]',
    },
    {
      filter: 'wrong_owner',
      label: 'Nhầm người khác',
      count: counts.wrongOwner,
      accentText: 'text-[#B91C1C]',
      activeBorder: 'border-[#DC2626]',
      activeBg: 'bg-[#FEF2F2]',
    },
    {
      filter: 'missing_in_excel',
      label: 'Thiếu trên Excel',
      count: counts.missingInExcel,
      accentText: 'text-[#C2410C]',
      activeBorder: 'border-[#EA580C]',
      activeBg: 'bg-[#FFF7ED]',
    },
    {
      filter: 'amount_mismatch',
      label: 'Lệch số tiền',
      count: counts.amountMismatch + counts.duplicateInExcel,
      accentText: 'text-[#B45309]',
      activeBorder: 'border-[#D97706]',
      activeBg: 'bg-[#FFFBEB]',
    },
    {
      filter: 'extra_in_excel',
      label: 'Dư trên Excel',
      count: counts.extraInExcel,
      accentText: 'text-[#1D4ED8]',
      activeBorder: 'border-[#2563EB]',
      activeBg: 'bg-[#EFF6FF]',
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* Thanh cân đối tổng tiền 2 bên nổi bật */}
      <div className="rounded-xl bg-[#0F1C2E] text-white border border-[#1E334D] p-5 shadow-[0_8px_24px_-8px_rgba(15,28,46,0.3)] grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <div className="text-xs text-slate-400">
            Tổng hoá đơn của bạn ({counts.totalMyInvoices} HĐ)
          </div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-white tracking-tight">
            {formatCurrency(myTotalAmount)}
          </div>
        </div>

        <div className="md:border-l md:border-white/12 md:pl-5">
          <div className="text-xs text-slate-400 truncate">
            Ghi trên Excel ({result.selectedOwners.join(', ') || 'Các HĐ khớp'})
          </div>
          <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-100 tracking-tight">
            {formatCurrency(excelOwnerTotalAmount)}
          </div>
        </div>

        <div className="md:border-l md:border-white/12 md:pl-5">
          <div className="text-xs text-slate-400">Chênh lệch tổng</div>
          <div
            className={cn(
              'mt-1.5 font-mono tabular-nums text-xl font-bold tracking-tight',
              totalDiff === 0
                ? 'text-emerald-300'
                : totalDiff < 0
                  ? 'text-rose-300'
                  : 'text-sky-300'
            )}
          >
            {totalDiff > 0 ? `+${formatCurrency(totalDiff)}` : formatCurrency(totalDiff)}
          </div>
        </div>
      </div>

      {/* 6 thẻ lọc trạng thái */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {cards.map((card) => {
          const isActive = activeFilter === card.filter;
          return (
            <button
              key={card.filter}
              type="button"
              onClick={() => onSelectFilter(card.filter)}
              className={cn(
                'text-left p-3.5 rounded-xl border transition-all cursor-pointer',
                isActive
                  ? `${card.activeBg} ${card.activeBorder} shadow-[0_2px_8px_rgba(16,24,40,0.06)]`
                  : 'bg-white border-[#E5E0D5] hover:border-[#B8B09E] hover:bg-[#FAF9F5]'
              )}
            >
              <div className="text-[11px] font-medium text-[#667085]">{card.label}</div>
              <div className={cn('text-2xl font-bold font-mono tabular-nums mt-1.5', card.accentText)}>
                {card.count}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
