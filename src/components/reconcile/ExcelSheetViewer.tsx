'use client';

import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ParsedSheetData, ReconciliationStatus } from '@/types/reconciliation';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { STATUS_LABELS } from '@/lib/excel/exporter';
import { normalizeVietnamese } from '@/lib/utils/format';

interface ExcelSheetViewerProps {
  sheetData: ParsedSheetData;
  excelRowStatusMap: Record<number, ReconciliationStatus>;
}

const STATUS_ROW_BG: Record<ReconciliationStatus, string> = {
  matched: 'bg-[#ECFDF5]/60',
  wrong_owner: 'bg-[#FEF2F2]',
  amount_mismatch: 'bg-[#FFFBEB]',
  missing_in_excel: '',
  extra_in_excel: 'bg-[#EFF6FF]/70',
  duplicate_in_excel: 'bg-[#FFFBEB]',
};

const STATUS_TONE: Record<ReconciliationStatus, BadgeTone> = {
  matched: 'success',
  wrong_owner: 'danger',
  amount_mismatch: 'warning',
  missing_in_excel: 'orange',
  extra_in_excel: 'info',
  duplicate_in_excel: 'warning',
};

export function ExcelSheetViewer({
  sheetData,
  excelRowStatusMap,
}: ExcelSheetViewerProps) {
  const [onlyRelated, setOnlyRelated] = useState(false);
  const [query, setQuery] = useState('');

  // Giới hạn số cột hiển thị hợp lý (tối đa 14 cột có tiêu đề để giữ bảng rõ nét)
  const visibleColCount = Math.min(sheetData.headers.length, 14);

  const visibleRows = useMemo(() => {
    const q = normalizeVietnamese(query);
    return sheetData.rows.filter((row) => {
      if (onlyRelated && !excelRowStatusMap[row.excelRowNumber]) {
        return false;
      }
      if (!q) return true;
      return normalizeVietnamese(row.displayCells.slice(0, visibleColCount).join(' ')).includes(q);
    });
  }, [sheetData.rows, onlyRelated, excelRowStatusMap, query, visibleColCount]);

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
            placeholder="Tìm trong bảng Excel..."
            className="w-full h-8 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F3D5E]"
          />
        </div>

        <div className="flex items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
            <input
              type="checkbox"
              checked={onlyRelated}
              onChange={(e) => setOnlyRelated(e.target.checked)}
              className="rounded border-slate-300 accent-[#0F3D5E] cursor-pointer"
            />
            Chỉ hiện dòng liên quan đến hoá đơn của tôi
          </label>
          <span className="text-slate-500">
            {visibleRows.length} / {sheetData.rows.length} dòng
          </span>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
              <th className="py-2 px-2.5 border-r border-slate-200 w-14 text-center">Dòng</th>
              <th className="py-2 px-2.5 border-r border-slate-200 w-40">Đối chiếu</th>
              {sheetData.headers.slice(0, visibleColCount).map((h, idx) => (
                <th
                  key={idx}
                  className="py-2 px-2.5 border-r border-slate-200 whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {visibleRows.map((row) => {
              const status = excelRowStatusMap[row.excelRowNumber];
              return (
                <tr
                  key={row.excelRowNumber}
                  className={status ? STATUS_ROW_BG[status] : 'bg-white hover:bg-slate-50'}
                >
                  <td className="py-2 px-2.5 border-r border-slate-200 text-center font-mono text-slate-500">
                    {row.excelRowNumber}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-200">
                    {status ? (
                      <Badge tone={STATUS_TONE[status]} dot>
                        {STATUS_LABELS[status]}
                      </Badge>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  {Array.from({ length: visibleColCount }).map((_, cIdx) => {
                    const isNumericCol =
                      cIdx === sheetData.mapping.afterVatCol ||
                      cIdx === sheetData.mapping.beforeVatCol;
                    const isInvCol = cIdx === sheetData.mapping.invoiceNumberCol;
                    return (
                      <td
                        key={cIdx}
                        className={`py-2 px-2.5 border-r border-slate-200 whitespace-nowrap ${
                          isNumericCol
                            ? 'text-right font-mono tabular-nums'
                            : isInvCol
                              ? 'font-mono tabular-nums font-medium text-[#0F3D5E]'
                              : 'text-slate-700'
                        }`}
                      >
                        {row.displayCells[cIdx] || ''}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
