'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FilePlus2,
  FileX2,
  Scale,
  Search,
  UserX,
  X,
} from 'lucide-react';
import type { ReconciliationItem, ReconciliationStatus } from '@/types/reconciliation';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { STATUS_LABELS } from '@/lib/excel/exporter';
import { formatCurrency, normalizeVietnamese } from '@/lib/utils/format';
import type { StatusFilter } from './ReconciliationStats';

interface ReconciliationTableProps {
  items: ReconciliationItem[];
  activeFilter: StatusFilter;
}

const PAGE_STEP = 80;

const STATUS_TONE: Record<ReconciliationStatus, BadgeTone> = {
  matched: 'success',
  wrong_owner: 'danger',
  amount_mismatch: 'warning',
  missing_in_excel: 'orange',
  extra_in_excel: 'info',
  duplicate_in_excel: 'warning',
};

const STATUS_ICON: Record<
  ReconciliationStatus,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  matched: CheckCircle2,
  wrong_owner: UserX,
  amount_mismatch: Scale,
  missing_in_excel: FileX2,
  extra_in_excel: FilePlus2,
  duplicate_in_excel: Copy,
};

const ROW_LEFT_BORDER: Record<ReconciliationStatus, string> = {
  matched: 'border-l-ledger',
  wrong_owner: 'border-l-stamp',
  amount_mismatch: 'border-l-amber',
  missing_in_excel: 'border-l-rust',
  extra_in_excel: 'border-l-blue',
  duplicate_in_excel: 'border-l-amber',
};

export function ReconciliationTable({ items, activeFilter }: ReconciliationTableProps) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_STEP);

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

  const visibleItems = useMemo(() => filtered.slice(0, limit), [filtered, limit]);
  const totalDisplayable = filtered.length;

  return (
    <div className="bg-surface border border-line rounded-[12px] shadow-[0_1px_2px_rgb(20_33_28/0.04)] overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.8}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm số hoá đơn, khách hàng, tên KD..."
            aria-label="Tìm trong bảng đối chiếu"
            className="w-full h-10 sm:h-9 pl-9 pr-8 rounded-[8px] border border-line-strong bg-paper text-[14px] text-ink placeholder:text-muted/65 focus:bg-surface focus:outline-none focus:border-ledger"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xoá từ khoá"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="text-[13px] text-muted">
          Hiển thị <strong className="font-mono text-ink">{filtered.length}</strong> /{' '}
          <span className="font-mono">{items.length}</span> mục
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-[14px] text-muted">
          Không có mục nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <>
          {/* Dạng bảng cho màn hình md trở lên */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="bg-paper border-b border-line app-col-head">
                  <th className="py-3 px-4 w-44">Trạng thái</th>
                  <th className="py-3 px-3.5 w-32">Số hoá đơn</th>
                  <th className="py-3 px-3.5 min-w-[200px]">Hoá đơn của bạn (PDF)</th>
                  <th className="py-3 px-3.5 min-w-[200px]">Dữ liệu Kế toán (Excel)</th>
                  <th className="py-3 px-3.5 w-36 text-right">Tiền PDF</th>
                  <th className="py-3 px-3.5 w-36 text-right">Tiền Excel</th>
                  <th className="py-3 px-4 min-w-[220px]">Chi tiết kiểm tra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleItems.map((item) => {
                  const Icon = STATUS_ICON[item.status];
                  return (
                    <tr
                      key={item.key}
                      className={`border-l-4 ${ROW_LEFT_BORDER[item.status]} hover:bg-paper/70 transition-colors`}
                    >
                      <td className="py-3 px-4 align-top">
                        <Badge tone={STATUS_TONE[item.status]}>
                          <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>{STATUS_LABELS[item.status]}</span>
                        </Badge>
                      </td>
                      <td className="py-3 px-3.5 align-top font-mono tabular-nums font-semibold text-ink">
                        {item.invoiceNumberDisplay}
                      </td>
                      <td className="py-3 px-3.5 align-top">
                        {item.invoice ? (
                          <div>
                            <div className="font-medium text-ink">{item.invoice.buyerName}</div>
                            <div className="text-[12px] text-muted mt-0.5 truncate max-w-[240px]">
                              {item.invoice.sourceFileName}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted text-[13px]">Chưa tải lên</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 align-top">
                        {item.excelRow ? (
                          <div>
                            <div className="font-medium text-ink">
                              {item.excelRow.customer || '—'}
                            </div>
                            <div className="text-[12px] text-muted mt-0.5 flex flex-wrap gap-1.5">
                              <span className="font-mono">Dòng #{item.excelRow.excelRowNumber}</span>
                              {item.excelRow.owner && (
                                <span>
                                  · KD:{' '}
                                  <strong
                                    className={
                                      item.status === 'wrong_owner' ? 'text-stamp' : 'text-ink'
                                    }
                                  >
                                    {item.excelRow.owner}
                                  </strong>
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted text-[13px]">Không có trên Excel</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 align-top text-right font-mono tabular-nums text-ink">
                        {item.expectedAmount !== undefined
                          ? formatCurrency(item.expectedAmount)
                          : '—'}
                      </td>
                      <td className="py-3 px-3.5 align-top text-right font-mono tabular-nums text-ink">
                        {item.actualExcelAmount !== undefined
                          ? formatCurrency(item.actualExcelAmount)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 align-top text-[13px] text-muted leading-relaxed">
                        {item.reason}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Dạng card cho mobile (< md) — không cuộn ngang ở 360px */}
          <div className="md:hidden divide-y divide-line">
            {visibleItems.map((item) => {
              const Icon = STATUS_ICON[item.status];
              return (
                <div
                  key={item.key}
                  className={`p-4 border-l-4 ${ROW_LEFT_BORDER[item.status]} space-y-2.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono tabular-nums text-[15px] font-semibold text-ink">
                      #{item.invoiceNumberDisplay}
                    </span>
                    <Badge tone={STATUS_TONE[item.status]}>
                      <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                      <span>{STATUS_LABELS[item.status]}</span>
                    </Badge>
                  </div>

                  <div className="text-[13px] text-ink font-medium">
                    {item.invoice?.buyerName || item.excelRow?.customer || '—'}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[12px] bg-paper rounded-[8px] p-2.5">
                    <div>
                      <div className="text-muted">Tiền PDF</div>
                      <div className="font-mono tabular-nums font-semibold text-ink mt-0.5">
                        {item.expectedAmount !== undefined
                          ? formatCurrency(item.expectedAmount)
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Tiền Excel</div>
                      <div className="font-mono tabular-nums font-semibold text-ink mt-0.5">
                        {item.actualExcelAmount !== undefined
                          ? formatCurrency(item.actualExcelAmount)
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <p className="text-[12px] text-muted leading-relaxed">{item.reason}</p>
                </div>
              );
            })}
          </div>

          {/* Nút tải thêm cho bảng lớn (1.000 dòng vẫn mượt) */}
          {totalDisplayable > limit && (
            <div className="p-3.5 border-t border-line bg-paper flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setLimit((n) => n + PAGE_STEP)}
              >
                Hiển thị thêm {Math.min(PAGE_STEP, totalDisplayable - limit)} dòng
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setLimit(totalDisplayable)}>
                Hiện tất cả ({totalDisplayable})
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
