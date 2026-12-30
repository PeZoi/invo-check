'use client';

import React from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { formatCurrency } from '@/lib/utils/format';
import type { TopBuyerItem } from './TopBuyersPanel';

interface KpiStripProps {
  totalAfterVat: number;
  prevMonthAfterVat: number | null;
  totalBeforeVat: number;
  totalVat: number;
  invoiceCount: number;
  uniqueBuyerCount: number;
  singleTopBuyer?: TopBuyerItem | null;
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
  singleTopBuyer,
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Khối trọng tâm: Cuộn giấy máy tính tiền — Tổng sau VAT 40/48px mono + Trước VAT & Thuế bên dưới */}
      <div className="lg:col-span-5 relative flex flex-col">
        <div className="flex-1 rounded-t-[12px] bg-surface border border-b-0 border-line p-5 flex flex-col justify-between shadow-[0_1px_2px_rgb(20_33_28/0.04)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-muted">
                Tổng sau VAT (cuộn cộng sổ)
              </span>
              {momPercent !== null ? (
                <span
                  className={
                    momPercent >= 0
                      ? 'inline-flex items-center gap-1 text-[12px] font-semibold text-ledger bg-ledger-soft border border-ledger-border px-2 py-0.5 rounded-[6px]'
                      : 'inline-flex items-center gap-1 text-[12px] font-semibold text-stamp bg-stamp-soft border border-stamp-border px-2 py-0.5 rounded-[6px]'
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
                <span className="text-[12px] text-muted">
                  {isAllMonths ? 'Lũy kế các tháng' : 'So với tháng trước: —'}
                </span>
              )}
            </div>

            <div className="mt-3 app-kpi-hero text-ink break-words">
              <RollingNumber value={totalAfterVat} formatter={formatCurrency} />
            </div>
          </div>

          {/* Kẻ nét đứt kiểu giấy in máy tính tiền */}
          <div className="mt-5 pt-3.5 border-t border-dashed border-line-strong space-y-2 text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted">Cộng tiền hàng (trước VAT)</span>
              <span className="font-mono tabular-nums font-medium text-ink">
                <RollingNumber value={totalBeforeVat} formatter={formatCurrency} />
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted">Tiền thuế GTGT</span>
              <span className="font-mono tabular-nums font-medium text-ledger">
                <RollingNumber value={totalVat} formatter={formatCurrency} />
              </span>
            </div>
          </div>
        </div>

        {/* Mép răng cưa cuộn giấy biên lai */}
        <div
          aria-hidden="true"
          className="h-2.5 w-full overflow-hidden border-x border-line bg-paper"
        >
          <svg
            viewBox="0 0 240 10"
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            <polygon
              points="0,0 240,0 240,2 234,9 228,2 222,9 216,2 210,9 204,2 198,9 192,2 186,9 180,2 174,9 168,2 162,9 156,2 150,9 144,2 138,9 132,2 126,9 120,2 114,9 108,2 102,9 96,2 90,9 84,2 78,9 72,2 66,9 60,2 54,9 48,2 42,9 36,2 30,9 24,2 18,9 12,2 6,9 0,2"
              fill="var(--color-surface)"
              stroke="var(--color-line)"
              strokeWidth="1"
            />
          </svg>
        </div>
      </div>

      {/* Khối 2: Số lượng hoá đơn & Khách hàng (tự gộp Khách hàng nổi bật khi chỉ có 1 khách) */}
      <div className="lg:col-span-3 rounded-[12px] bg-surface border border-line shadow-[0_1px_2px_rgb(20_33_28/0.04)] p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-muted">Số lượng chứng từ</span>
            <FileText className="w-4 h-4 text-muted" strokeWidth={1.75} />
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="app-kpi-num text-ink">{invoiceCount}</span>
            <span className="text-[13px] font-medium text-muted">hoá đơn</span>
          </div>

          <p className="mt-1.5 text-[13px] text-muted">
            Từ <strong className="font-semibold text-ink font-mono">{uniqueBuyerCount}</strong> đơn
            vị mua hàng
          </p>

          {/* Gộp "Khách hàng nổi bật" vào card số lượng khi chỉ có 1 khách */}
          {singleTopBuyer && (
            <div className="mt-3 pt-3 border-t border-dashed border-line text-[12px]">
              <div className="flex items-center gap-1.5 text-muted">
                <Building2 className="w-3.5 h-3.5 shrink-0 text-ledger" strokeWidth={1.85} />
                <span>Khách hàng duy nhất trong kỳ</span>
              </div>
              <div
                className="font-semibold text-ink truncate mt-1"
                title={singleTopBuyer.buyerName}
              >
                {singleTopBuyer.buyerName}
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-line flex items-center justify-between gap-2 text-[13px]">
          <span className="text-muted">Bình quân / HĐ</span>
          <span className="font-mono tabular-nums font-medium text-ink">
            {formatCurrency(avgPerInvoice)}
          </span>
        </div>
      </div>

      {/* Khối 3: Trạng thái đối chiếu kế toán */}
      <div
        className={
          latestSnapshot
            ? issueCount === 0
              ? 'lg:col-span-4 rounded-[12px] bg-surface border border-ledger-border border-t-4 border-t-ledger shadow-[0_1px_2px_rgb(20_33_28/0.04)] p-5 flex flex-col justify-between'
              : 'lg:col-span-4 rounded-[12px] bg-surface border border-stamp-border border-t-4 border-t-stamp shadow-[0_1px_2px_rgb(20_33_28/0.04)] p-5 flex flex-col justify-between'
            : 'lg:col-span-4 rounded-[12px] bg-surface border border-line border-t-4 border-t-amber shadow-[0_1px_2px_rgb(20_33_28/0.04)] p-5 flex flex-col justify-between'
        }
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-muted">Đối chiếu kế toán</span>
            {latestSnapshot ? (
              issueCount === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-ledger" strokeWidth={2} />
              ) : (
                <ShieldAlert className="w-4 h-4 text-stamp" strokeWidth={2} />
              )
            ) : (
              <Clock className="w-4 h-4 text-amber" strokeWidth={2} />
            )}
          </div>

          {latestSnapshot ? (
            issueCount === 0 ? (
              <div className="mt-3">
                <div className="text-[20px] leading-7 font-semibold text-ledger tracking-tight">
                  Khớp{' '}
                  <span className="font-mono tabular-nums">
                    {latestSnapshot.counts.matched}/{latestSnapshot.counts.totalMyInvoices}
                  </span>{' '}
                  HĐ
                </div>
                <p className="app-subtext mt-1">
                  Không phát hiện thiếu, nhầm người hoặc lệch tiền trên sheet{' '}
                  <strong className="font-mono text-ink">{latestSnapshot.sheetName}</strong>.
                </p>
              </div>
            ) : (
              <div className="mt-3">
                <div className="text-[20px] leading-7 font-semibold text-stamp tracking-tight">
                  <span className="font-mono tabular-nums">{issueCount}</span> sai lệch cần xử lý
                </div>
                <p className="app-subtext mt-1">
                  Đã khớp{' '}
                  <span className="font-mono text-ink">
                    {latestSnapshot.counts.matched}/{latestSnapshot.counts.totalMyInvoices}
                  </span>{' '}
                  HĐ trên sheet{' '}
                  <strong className="font-mono text-ink">{latestSnapshot.sheetName}</strong>.
                </p>
              </div>
            )
          ) : (
            <div className="mt-3">
              <div className="text-[20px] leading-7 font-semibold text-ink tracking-tight">
                Chưa đối chiếu Excel
              </div>
              <p className="app-subtext mt-1">
                Nạp file tổng hợp cuối tháng của kế toán để rà soát sai lệch trong vài giây.
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-[13px]">
          <span className="text-muted">
            {latestSnapshot ? 'Kiểm tra lại khi có file mới' : 'Sẵn sàng đối chiếu'}
          </span>
          <Link
            href="/app/reconcile"
            className="font-semibold text-ledger hover:underline shrink-0"
          >
            Mở đối chiếu
          </Link>
        </div>
      </div>
    </div>
  );
}
