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
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {cards.map((card) => {
          const isActive = activeFilter === card.filter;
          return (
            <button
              key={card.filter}
              type="button"
              onClick={() => onSelectFilter(card.filter)}
              className={cn(
                'text-left p-3 rounded-lg border transition-colors cursor-pointer',
                isActive
                  ? `${card.activeBg} ${card.activeBorder}`
                  : 'bg-white border-slate-200 hover:border-slate-300'
              )}
            >
              <div className="text-[11px] font-medium text-slate-500">{card.label}</div>
              <div className={cn('text-xl font-bold font-mono tabular-nums mt-1', card.accentText)}>
                {card.count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Thanh so sánh tổng tiền 2 bên */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-slate-500">Tổng hoá đơn của bạn ({counts.totalMyInvoices} HĐ):</span>
            <span className="ml-2 font-mono tabular-nums font-semibold text-slate-900 text-sm">
              {formatCurrency(myTotalAmount)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">
              Tổng ghi cho bạn trên Excel ({result.selectedOwners.join(', ') || 'Các HĐ khớp'}):
            </span>
            <span className="ml-2 font-mono tabular-nums font-semibold text-slate-900 text-sm">
              {formatCurrency(excelOwnerTotalAmount)}
            </span>
          </div>
        </div>
        <div>
          <span className="text-slate-500">Chênh lệch tổng:</span>
          <span
            className={cn(
              'ml-2 font-mono tabular-nums font-semibold text-sm',
              totalDiff === 0
                ? 'text-[#047857]'
                : totalDiff < 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#1D4ED8]'
            )}
          >
            {totalDiff > 0 ? `+${formatCurrency(totalDiff)}` : formatCurrency(totalDiff)}
          </span>
        </div>
      </div>
    </div>
  );
}
