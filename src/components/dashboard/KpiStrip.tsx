'use client';

import React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  FileText,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { formatCurrency } from '@/lib/utils/format';

interface KpiStripProps {
  totalAfterVat: number;
  prevMonthAfterVat: number | null;
  totalBeforeVat: number;
  totalVat: number;
  invoiceCount: number;
  uniqueBuyerCount: number;
  latestSnapshot: ReconciliationSummarySnapshot | null;
  isAllMonths: boolean;
}

export function KpiStrip({
  totalAfterVat,
  prevMonthAfterVat,
  totalBeforeVat,
  totalVat,
  invoiceCount,
  uniqueBuyerCount,
  latestSnapshot,
  isAllMonths,
}: KpiStripProps) {
  const avgPerInvoice = invoiceCount > 0 ? Math.round(totalAfterVat / invoiceCount) : 0;

  let momPercent: number | null = null;
  if (!isAllMonths && prevMonthAfterVat !== null && prevMonthAfterVat > 0) {
    momPercent = ((totalAfterVat - prevMonthAfterVat) / prevMonthAfterVat) * 100;
  }

  const issueCount = latestSnapshot
    ? latestSnapshot.counts.wrongOwner +
      latestSnapshot.counts.missingInExcel +
      latestSnapshot.counts.amountMismatch +
      latestSnapshot.counts.duplicateInExcel +
      latestSnapshot.counts.extraInExcel
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Khối trọng tâm: Tổng thanh toán sau VAT + Cơ cấu Tiền hàng / Thuế GTGT */}
      <div className="lg:col-span-5 rounded-xl bg-[#0F1C2E] text-white p-5 sm:p-6 shadow-[0_8px_24px_-8px_rgba(15,28,46,0.35)] border border-[#1E334D] flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              Tổng thanh toán sau VAT
            </span>
            {momPercent !== null ? (
              <span
                className={
                  momPercent >= 0
                    ? 'inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-md'
                    : 'inline-flex items-center gap-1 text-xs font-semibold text-rose-300 bg-rose-500/15 px-2 py-0.5 rounded-md'
                }
              >
                {momPercent >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" strokeWidth={2} />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" strokeWidth={2} />
                )}
                {momPercent >= 0 ? `+${momPercent.toFixed(1)}%` : `${momPercent.toFixed(1)}%`}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                {isAllMonths ? 'Lũy kế các tháng' : 'Kỳ đầu tiên'}
              </span>
            )}
          </div>

          <div className="mt-3 font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {formatCurrency(totalAfterVat)}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/12 grid grid-cols-2 gap-4">
          <div>
            <div className="text-[11px] text-slate-400">Tiền hàng trước VAT</div>
            <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-slate-100">
              {formatCurrency(totalBeforeVat)}
            </div>
          </div>
          <div className="border-l border-white/12 pl-4">
            <div className="text-[11px] text-slate-400">Thuế GTGT</div>
            <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-[#FCD34D]">
              {formatCurrency(totalVat)}
            </div>
          </div>
        </div>
      </div>

      {/* Khối 2: Quy mô chứng từ & Khách hàng */}
      <div className="lg:col-span-3 rounded-xl bg-white border border-[#E5E0D5] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#667085]">Quy mô chứng từ</span>
            <FileText className="w-4 h-4 text-[#98A2B3]" strokeWidth={1.75} />
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-3xl font-bold text-[#101828] tracking-tight">
              {invoiceCount}
            </span>
            <span className="text-xs font-medium text-[#475467]">hoá đơn</span>
          </div>

          <p className="mt-1.5 text-xs text-[#667085]">
            Phát sinh từ <strong className="font-semibold text-[#101828]">{uniqueBuyerCount}</strong> đơn vị mua hàng
          </p>
        </div>

        <div className="mt-5 pt-3.5 border-t border-[#ECE8DF] flex items-center justify-between gap-2 text-xs">
          <span className="text-[#667085]">Bình quân / HĐ</span>
          <span className="font-mono tabular-nums font-semibold text-[#101828]">
            {formatCurrency(avgPerInvoice)}
          </span>
        </div>
      </div>

      {/* Khối 3: Trạng thái đối chiếu kế toán */}
      <div
        className={
          latestSnapshot
            ? issueCount === 0
              ? 'lg:col-span-4 rounded-xl bg-white border border-[#E5E0D5] border-t-2 border-t-[#059669] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5 flex flex-col justify-between'
              : 'lg:col-span-4 rounded-xl bg-white border border-[#E5E0D5] border-t-2 border-t-[#B91C1C] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5 flex flex-col justify-between'
            : 'lg:col-span-4 rounded-xl bg-white border border-[#E5E0D5] border-t-2 border-t-[#B45309] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5 flex flex-col justify-between'
        }
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#667085]">Đối chiếu kế toán</span>
            {latestSnapshot ? (
              issueCount === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-[#059669]" strokeWidth={2} />
              ) : (
                <ShieldAlert className="w-4 h-4 text-[#B91C1C]" strokeWidth={2} />
              )
            ) : (
              <Clock className="w-4 h-4 text-[#B45309]" strokeWidth={2} />
            )}
          </div>

          {latestSnapshot ? (
            issueCount === 0 ? (
              <div className="mt-3">
                <div className="text-lg font-bold text-[#065F46] tracking-tight">
                  Khớp hoàn toàn {latestSnapshot.counts.matched}/{latestSnapshot.counts.totalMyInvoices} HĐ
                </div>
                <p className="text-xs text-[#667085] mt-1">
                  Không phát hiện thiếu, nhầm người hoặc lệch tiền trên sheet{' '}
                  <span className="font-medium text-[#101828]">{latestSnapshot.sheetName}</span>.
                </p>
              </div>
            ) : (
              <div className="mt-3">
                <div className="text-lg font-bold text-[#991B1B] tracking-tight">
                  {issueCount} sai lệch cần xử lý
                </div>
                <p className="text-xs text-[#667085] mt-1">
                  Đã khớp {latestSnapshot.counts.matched}/{latestSnapshot.counts.totalMyInvoices} HĐ trên sheet{' '}
                  <span className="font-medium text-[#101828]">{latestSnapshot.sheetName}</span>.
                </p>
              </div>
            )
          ) : (
            <div className="mt-3">
              <div className="text-lg font-bold text-[#101828] tracking-tight">
                Chưa đối chiếu Excel
              </div>
              <p className="text-xs text-[#667085] mt-1">
                Tải file tổng hợp cuối tháng của kế toán để tự động rà soát sai lệch.
              </p>
            </div>
          )}
        </div>

        <div className="mt-5 pt-3.5 border-t border-[#ECE8DF] flex items-center justify-between text-xs">
          <span className="text-[#667085]">
            {latestSnapshot ? 'Cập nhật lại khi có file mới' : 'Sẵn sàng đối chiếu'}
          </span>
          <Link
            href="/reconcile"
            className="font-semibold text-[#102A43] hover:text-[#B45309] transition-colors shrink-0"
          >
            Mở đối chiếu
          </Link>
        </div>
      </div>
    </div>
  );
}
