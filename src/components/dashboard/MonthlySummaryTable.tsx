'use client';

import React from 'react';
import Link from 'next/link';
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
        <div className="p-8 text-center text-xs text-slate-500">
          Chưa có tháng nào phát sinh hoá đơn.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-4">Kỳ tháng</th>
                <th className="py-2.5 px-4 text-right">Số hoá đơn</th>
                <th className="py-2.5 px-4 text-right">Tổng tiền hàng</th>
                <th className="py-2.5 px-4 text-right">Tổng thanh toán (Sau VAT)</th>
                <th className="py-2.5 px-4">Trạng thái đối chiếu</th>
                <th className="py-2.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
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
                      isSelected ? 'bg-[#EDF4F8]/60' : 'hover:bg-slate-50/80 transition-colors'
                    }
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() => onSelectMonth(row.month)}
                        className="hover:text-[#0F3D5E] hover:underline cursor-pointer"
                      >
                        {formatAccountingMonth(row.month)}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {row.invoiceCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(row.totalBeforeVat)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(row.totalAfterVat)}
                    </td>
                    <td className="py-3 px-4">
                      {snap ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={issues === 0 ? 'success' : 'danger'} dot>
                            {issues === 0
                              ? `Khớp ${snap.counts.matched}/${snap.counts.totalMyInvoices}`
                              : `${issues} cảnh báo`}
                          </Badge>
                          <span className="text-[11px] text-slate-500">
                            {formatDateTimeDisplay(snap.checkedAt)}
                          </span>
                        </div>
                      ) : (
                        <Badge tone="neutral" dot>
                          Chưa kiểm tra
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-3">
                        <Link
                          href="/invoices"
                          onClick={() => onSelectMonth(row.month)}
                          className="font-medium text-slate-600 hover:text-[#0F3D5E] hover:underline"
                        >
                          Xem hoá đơn
                        </Link>
                        <Link
                          href="/reconcile"
                          onClick={() => onSelectMonth(row.month)}
                          className="font-medium text-[#0F3D5E] hover:underline"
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
      )}
    </Card>
  );
}
