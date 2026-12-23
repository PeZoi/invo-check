'use client';

import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ReconciliationItem, ReconciliationStatus } from '@/types/reconciliation';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { STATUS_LABELS } from '@/lib/excel/exporter';
import { formatCurrency, normalizeVietnamese } from '@/lib/utils/format';
import type { StatusFilter } from './ReconciliationStats';

interface ReconciliationTableProps {
  items: ReconciliationItem[];
  activeFilter: StatusFilter;
}

const STATUS_TONE: Record<ReconciliationStatus, BadgeTone> = {
  matched: 'success',
  wrong_owner: 'danger',
  amount_mismatch: 'warning',
  missing_in_excel: 'orange',
  extra_in_excel: 'info',
  duplicate_in_excel: 'warning',
};

const ROW_LEFT_BORDER: Record<ReconciliationStatus, string> = {
  matched: 'border-l-emerald-500',
  wrong_owner: 'border-l-red-600',
  amount_mismatch: 'border-l-amber-500',
  missing_in_excel: 'border-l-orange-500',
  extra_in_excel: 'border-l-blue-600',
  duplicate_in_excel: 'border-l-amber-600',
};

export function ReconciliationTable({ items, activeFilter }: ReconciliationTableProps) {
  const [query, setQuery] = useState('');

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

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm số hoá đơn, khách hàng, tên KD..."
            className="w-full h-8 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F3D5E]"
          />
        </div>
        <div className="text-xs text-slate-500">
          Hiển thị <strong className="text-slate-800">{filtered.length}</strong> / {items.length}{' '}
          mục
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500">
          Không có mục nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3.5 w-40">Trạng thái</th>
                <th className="py-2.5 px-3.5 w-28">Số hoá đơn</th>
                <th className="py-2.5 px-3.5 min-w-[200px]">Hoá đơn của bạn (PDF)</th>
                <th className="py-2.5 px-3.5 min-w-[200px]">Dữ liệu Kế toán (Excel)</th>
                <th className="py-2.5 px-3.5 w-32 text-right">Tiền PDF</th>
                <th className="py-2.5 px-3.5 w-32 text-right">Tiền Excel</th>
                <th className="py-2.5 px-3.5 min-w-[240px]">Chi tiết kiểm tra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((item) => (
                <tr
                  key={item.key}
                  className={`border-l-4 ${ROW_LEFT_BORDER[item.status]} hover:bg-slate-50/70 transition-colors`}
                >
                  <td className="py-2.5 px-3.5 align-top">
                    <Badge tone={STATUS_TONE[item.status]} dot>
                      {STATUS_LABELS[item.status]}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3.5 align-top font-mono tabular-nums font-semibold text-[#0F3D5E]">
                    {item.invoiceNumberDisplay}
                  </td>
                  <td className="py-2.5 px-3.5 align-top">
                    {item.invoice ? (
                      <div>
                        <div className="font-medium text-slate-900">{item.invoice.buyerName}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.invoice.sourceFileName}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Chưa tải lên</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 align-top">
                    {item.excelRow ? (
                      <div>
                        <div className="font-medium text-slate-900">
                          {item.excelRow.customer || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-2">
                          <span>Dòng #{item.excelRow.excelRowNumber}</span>
                          {item.excelRow.owner && (
                            <span>
                              · KD:{' '}
                              <strong
                                className={
                                  item.status === 'wrong_owner'
                                    ? 'text-[#B91C1C]'
                                    : 'text-slate-700'
                                }
                              >
                                {item.excelRow.owner}
                              </strong>
                            </span>
                          )}
                          {item.excelRow.secondaryOwner && (
                            <span>· PT: {item.excelRow.secondaryOwner}</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Không có trên Excel</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 align-top text-right font-mono tabular-nums text-slate-800">
                    {item.expectedAmount !== undefined ? formatCurrency(item.expectedAmount) : '—'}
                  </td>
                  <td className="py-2.5 px-3.5 align-top text-right font-mono tabular-nums text-slate-800">
                    {item.actualExcelAmount !== undefined
                      ? formatCurrency(item.actualExcelAmount)
                      : '—'}
                  </td>
                  <td className="py-2.5 px-3.5 align-top text-slate-700 leading-relaxed">
                    {item.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
