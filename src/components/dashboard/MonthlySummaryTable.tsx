'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatAccountingMonth, formatCurrency, formatDateTimeDisplay } from '@/lib/utils/format';

export interface MonthlySummaryRow {
  month: string;
  invoiceCount: number;
  totalBeforeVat: number;
  totalAfterVat: number;
  latestSnapshot: ReconciliationSummarySnapshot | null;
}

interface MonthlySummaryTableProps {
  rows: MonthlySummaryRow[];
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
}

export function MonthlySummaryTable({
  rows,
  selectedMonth,
  onSelectMonth,
}: MonthlySummaryTableProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Bảng tổng hợp theo từng tháng"
        description="Theo dõi giá trị hoá đơn và tình trạng chốt đối chiếu với kế toán qua các tháng."
      />

      {rows.length === 0 ? (
        <div className="p-8 text-center text-[13px] text-muted">
          Chưa có tháng nào phát sinh hoá đơn.
        </div>
      ) : (
        <>
          {/* Bảng cho md+ */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="bg-paper border-b border-line app-col-head">
                  <th className="py-3 px-5">Kỳ tháng</th>
                  <th className="py-3 px-4 text-right">Số hoá đơn</th>
                  <th className="py-3 px-4 text-right">Trước VAT</th>
                  <th className="py-3 px-4 text-right">Tổng sau VAT</th>
                  <th className="py-3 px-4">Trạng thái đối chiếu</th>
                  <th className="py-3 px-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => {
                  const snap = row.latestSnapshot;
                  const issues = snap
                    ? snap.counts.wrongOwner +
                      snap.counts.missingInExcel +
                      snap.counts.amountMismatch +
                      snap.counts.duplicateInExcel +
                      snap.counts.extraInExcel
                    : 0;
                  const isSelected = row.month === selectedMonth;

                  return (
                    <tr
                      key={row.month}
                      className={
                        isSelected
                          ? 'bg-ledger-soft/45 border-l-4 border-l-ledger'
                          : 'hover:bg-paper/75 transition-colors'
                      }
                    >
                      <td className="py-3.5 px-5 font-semibold text-ink">
                        <button
                          type="button"
                          onClick={() => onSelectMonth(row.month)}
                          className="hover:text-ledger transition-colors cursor-pointer"
                        >
                          {formatAccountingMonth(row.month)}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-ink">
                        {row.invoiceCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-muted">
                        {formatCurrency(row.totalBeforeVat)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-ink">
                        {formatCurrency(row.totalAfterVat)}
                      </td>
                      <td className="py-3.5 px-4">
                        {snap ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={issues === 0 ? 'success' : 'danger'}>
                              {issues === 0 ? (
                                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                              ) : (
                                <ShieldAlert className="w-3.5 h-3.5" strokeWidth={2} />
                              )}
                              <span>
                                {issues === 0
                                  ? `Khớp ${snap.counts.matched}/${snap.counts.totalMyInvoices}`
                                  : `${issues} sai lệch`}
                              </span>
                            </Badge>
                            <span className="text-[12px] text-muted font-mono">
                              {formatDateTimeDisplay(snap.checkedAt)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[13px] text-muted">Chưa đối chiếu</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right text-[13px]">
                        <div className="inline-flex items-center gap-4">
                          <Link
                            href="/app/invoices"
                            onClick={() => onSelectMonth(row.month)}
                            className="font-medium text-muted hover:text-ink transition-colors"
                          >
                            Hoá đơn
                          </Link>
                          <Link
                            href="/app/reconcile"
                            onClick={() => onSelectMonth(row.month)}
                            className="font-semibold text-ledger hover:underline"
                          >
                            Đối chiếu
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Card cho mobile (< md) */}
          <div className="md:hidden divide-y divide-line">
            {rows.map((row) => {
              const snap = row.latestSnapshot;
              const issues = snap
                ? snap.counts.wrongOwner +
                  snap.counts.missingInExcel +
                  snap.counts.amountMismatch +
                  snap.counts.duplicateInExcel +
                  snap.counts.extraInExcel
                : 0;
              const isSelected = row.month === selectedMonth;

              return (
                <div
                  key={row.month}
                  className={
                    isSelected
                      ? 'p-4 bg-ledger-soft/40 border-l-4 border-l-ledger space-y-2.5'
                      : 'p-4 space-y-2.5'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectMonth(row.month)}
                      className="text-[15px] font-semibold text-ink hover:text-ledger cursor-pointer"
                    >
                      {formatAccountingMonth(row.month)}
                    </button>
                    {snap ? (
                      <Badge tone={issues === 0 ? 'success' : 'danger'}>
                        {issues === 0
                          ? `Khớp ${snap.counts.matched}/${snap.counts.totalMyInvoices}`
                          : `${issues} sai lệch`}
                      </Badge>
                    ) : (
                      <span className="text-[12px] text-muted">Chưa đối chiếu</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-muted">
                      <span className="font-mono text-ink font-medium">{row.invoiceCount}</span> HĐ
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-ink">
                      {formatCurrency(row.totalAfterVat)}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-4 pt-1 text-[13px]">
                    <Link
                      href="/app/invoices"
                      onClick={() => onSelectMonth(row.month)}
                      className="font-medium text-muted"
                    >
                      Xem hoá đơn
                    </Link>
                    <Link
                      href="/app/reconcile"
                      onClick={() => onSelectMonth(row.month)}
                      className="font-semibold text-ledger"
                    >
                      Đối chiếu
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}
