'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Receipt,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { formatCurrency } from '@/lib/utils/format';
import { Badge } from '@/components/ui/Badge';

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
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* KPI 1: Tổng thanh toán sau VAT */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Tổng thanh toán (Sau VAT)
          </span>
          <Wallet className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
        </div>
        <div className="mt-2.5 font-mono tabular-nums text-xl font-bold text-slate-900 tracking-tight">
          {formatCurrency(totalAfterVat)}
        </div>
        <div className="mt-2 text-xs flex items-center gap-1.5">
          {momPercent !== null ? (
            <>
              {momPercent >= 0 ? (
                <span className="inline-flex items-center gap-0.5 font-medium text-[#047857]">
                  <TrendingUp className="w-3.5 h-3.5" strokeWidth={2} />
                  +{momPercent.toFixed(1)}%
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 font-medium text-[#B91C1C]">
                  <TrendingDown className="w-3.5 h-3.5" strokeWidth={2} />
                  {momPercent.toFixed(1)}%
                </span>
              )}
              <span className="text-slate-500">so với tháng trước</span>
            </>
          ) : (
            <span className="text-slate-500">
              {isAllMonths ? 'Tổng lũy kế toàn bộ các tháng' : 'Chưa có số liệu tháng liền trước'}
            </span>
          )}
        </div>
      </div>

      {/* KPI 2: Tiền hàng (Trước VAT) */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Tổng tiền hàng (Trước VAT)</span>
          <Receipt className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
        </div>
        <div className="mt-2.5 font-mono tabular-nums text-xl font-bold text-slate-900 tracking-tight">
          {formatCurrency(totalBeforeVat)}
        </div>
        <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
          <span>Thuế GTGT:</span>
          <span className="font-mono tabular-nums font-medium text-slate-700">
            {formatCurrency(totalVat)}
          </span>
        </div>
      </div>

      {/* KPI 3: Số lượng hoá đơn */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Số lượng hoá đơn</span>
          <FileText className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="font-mono tabular-nums text-xl font-bold text-slate-900 tracking-tight">
            {invoiceCount}
          </span>
          <span className="text-xs text-slate-500">hoá đơn · {uniqueBuyerCount} khách hàng</span>
        </div>
        <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
          <span>Bình quân / HĐ:</span>
          <span className="font-mono tabular-nums font-medium text-slate-700">
            {formatCurrency(avgPerInvoice)}
          </span>
        </div>
      </div>

      {/* KPI 4: Trạng thái đối chiếu kế toán */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Đối chiếu kế toán</span>
          {latestSnapshot ? (
            issueCount === 0 ? (
              <CheckCircle2 className="w-4 h-4 text-[#047857]" strokeWidth={1.75} />
            ) : (
              <ShieldAlert className="w-4 h-4 text-[#B91C1C]" strokeWidth={1.75} />
            )
          ) : (
            <Clock className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
          )}
        </div>

        <div className="mt-2.5">
          {latestSnapshot ? (
            issueCount === 0 ? (
              <div className="flex items-center gap-2">
                <Badge tone="success" dot>
                  Đã khớp {latestSnapshot.counts.matched}/{latestSnapshot.counts.totalMyInvoices} HĐ
                </Badge>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Badge tone="danger" dot>
                  {issueCount} sai lệch cần kiểm tra
                </Badge>
              </div>
            )
          ) : (
            <Badge tone="neutral" dot>
              Chưa đối chiếu Excel
            </Badge>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs">
          <span className="text-slate-500 truncate">
            {latestSnapshot ? `Sheet ${latestSnapshot.sheetName}` : 'Kiểm tra cuối tháng'}
          </span>
          <Link
            href="/reconcile"
            className="inline-flex items-center gap-1 font-medium text-[#0F3D5E] hover:underline shrink-0"
          >
            Đối chiếu
            <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </Link>
        </div>
      </div>
    </div>
  );
}
