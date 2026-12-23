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
    <div className="bg-white border border-[#E5E0D5] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#ECE8DF] flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm số hoá đơn, khách hàng, tên KD..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D3CCBE] bg-[#FAF9F5] text-xs text-[#101828] placeholder:text-[#98A2B3] focus:bg-white focus:outline-none focus:border-[#102A43]"
          />
        </div>
        <div className="text-xs text-[#667085]">
          Hiển thị <strong className="text-[#101828]">{filtered.length}</strong> / {items.length}{' '}
          mục
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-[#667085]">
          Không có mục nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF9F5] border-b border-[#ECE8DF] text-[#475467] font-semibold">
                <th className="py-3 px-4 w-40">Trạng thái</th>
                <th className="py-3 px-3.5 w-28">Số hoá đơn</th>
                <th className="py-3 px-3.5 min-w-[200px]">Hoá đơn của bạn (PDF)</th>
                <th className="py-3 px-3.5 min-w-[200px]">Dữ liệu Kế toán (Excel)</th>
                <th className="py-3 px-3.5 w-32 text-right">Tiền PDF</th>
                <th className="py-3 px-3.5 w-32 text-right">Tiền Excel</th>
                <th className="py-3 px-4 min-w-[240px]">Chi tiết kiểm tra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF]">
              {filtered.map((item) => (
                <tr
                  key={item.key}
                  className={`border-l-4 ${ROW_LEFT_BORDER[item.status]} hover:bg-[#FAF9F5] transition-colors`}
                >
                  <td className="py-3 px-4 align-top">
                    <Badge tone={STATUS_TONE[item.status]}>
                      {STATUS_LABELS[item.status]}
                    </Badge>
                  </td>
                  <td className="py-3 px-3.5 align-top font-mono tabular-nums font-bold text-[#102A43]">
                    {item.invoiceNumberDisplay}
                  </td>
                  <td className="py-3 px-3.5 align-top">
                    {item.invoice ? (
                      <div>
                        <div className="font-medium text-[#101828]">{item.invoice.buyerName}</div>
                        <div className="text-[11px] text-[#667085] mt-0.5">
                          {item.invoice.sourceFileName}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#98A2B3] italic">Chưa tải lên</span>
                    )}
                  </td>
                  <td className="py-3 px-3.5 align-top">
                    {item.excelRow ? (
                      <div>
                        <div className="font-medium text-[#101828]">
                          {item.excelRow.customer || '—'}
                        </div>
                        <div className="text-[11px] text-[#667085] mt-0.5 flex flex-wrap gap-2">
                          <span>Dòng #{item.excelRow.excelRowNumber}</span>
                          {item.excelRow.owner && (
                            <span>
                              · KD:{' '}
                              <strong
                                className={
                                  item.status === 'wrong_owner'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#344054]'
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
                      <span className="text-[#98A2B3] italic">Không có trên Excel</span>
                    )}
                  </td>
                  <td className="py-3 px-3.5 align-top text-right font-mono tabular-nums text-[#344054]">
                    {item.expectedAmount !== undefined ? formatCurrency(item.expectedAmount) : '—'}
                  </td>
                  <td className="py-3 px-3.5 align-top text-right font-mono tabular-nums text-[#344054]">
                    {item.actualExcelAmount !== undefined
                      ? formatCurrency(item.actualExcelAmount)
                      : '—'}
                  </td>
                  <td className="py-3 px-4 align-top text-[#475467] leading-relaxed">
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
