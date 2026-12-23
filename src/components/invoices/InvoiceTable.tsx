'use client';

import React, { useCallback, useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Layers,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import type { Invoice } from '@/types/invoice';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { exportInvoicesToExcel } from '@/lib/storage/backup';
import {
  formatAccountingMonth,
  formatCurrency,
  formatDateTimeDisplay,
  normalizeVietnamese,
} from '@/lib/utils/format';

interface InvoiceTableProps {
  invoices: Invoice[];
  selectedMonthLabel: string;
  onEdit: (invoice: Invoice) => void;
  onDelete: (ids: string[]) => void;
  onBulkChangeMonth: (ids: string[], targetMonth: string) => void;
  onRequestUpload: () => void;
}

const columnHelper = createColumnHelper<Invoice>();

export function InvoiceTable({
  invoices,
  selectedMonthLabel,
  onEdit,
  onDelete,
  onBulkChangeMonth,
  onRequestUpload,
}: InvoiceTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'addedAt', desc: true }]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTargetMonth, setBulkTargetMonth] = useState('');

  const filteredData = useMemo(() => {
    const q = normalizeVietnamese(searchQuery);
    if (!q) return invoices;
    return invoices.filter((inv) => {
      const hay = normalizeVietnamese(
        `${inv.invoiceNumber} ${inv.invoiceSymbol || ''} ${inv.buyerName} ${inv.buyerTaxCode || ''} ${inv.sourceFileName} ${inv.note || ''}`
      );
      return hay.includes(q);
    });
  }, [invoices, searchQuery]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allVisibleSelected =
    filteredData.length > 0 && filteredData.every((item) => selectedIds.has(item.id));

  const toggleSelectAll = useCallback(() => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredData.map((i) => i.id)));
    }
  }, [allVisibleSelected, filteredData]);

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: 'select',
        header: () => (
          <input
            type="checkbox"
            aria-label="Chọn tất cả hoá đơn"
            checked={allVisibleSelected}
            onChange={toggleSelectAll}
            className="rounded border-slate-300 accent-[#0F3D5E] cursor-pointer"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Chọn hoá đơn ${row.original.invoiceNumber}`}
            checked={selectedIds.has(row.original.id)}
            onChange={() => toggleSelect(row.original.id)}
            className="rounded border-slate-300 accent-[#0F3D5E] cursor-pointer"
          />
        ),
      }),
      columnHelper.accessor('addedAt', {
        header: 'Mốc ngày giờ thêm',
        cell: (info) => (
          <div>
            <div className="font-mono tabular-nums text-xs text-slate-800">
              {formatDateTimeDisplay(info.getValue())}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {formatAccountingMonth(info.row.original.accountingMonth)}
            </div>
          </div>
        ),
      }),
      columnHelper.accessor('invoiceNumber', {
        header: 'Số hoá đơn',
        cell: (info) => (
          <div>
            <div className="font-mono tabular-nums text-xs font-semibold text-[#0F3D5E]">
              {info.getValue()}
            </div>
            {info.row.original.invoiceSymbol && (
              <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                {info.row.original.invoiceSymbol}
              </div>
            )}
          </div>
        ),
      }),
      columnHelper.accessor('buyerName', {
        header: 'Tên người mua / Đơn vị',
        cell: (info) => (
          <div className="max-w-[340px]">
            <div className="text-xs font-medium text-slate-900 leading-snug">
              {info.getValue() || '—'}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
              {info.row.original.buyerTaxCode && (
                <span className="font-mono">MST: {info.row.original.buyerTaxCode}</span>
              )}
              {info.row.original.note && (
                <span className="truncate max-w-[200px]" title={info.row.original.note}>
                  · {info.row.original.note}
                </span>
              )}
            </div>
          </div>
        ),
      }),
      columnHelper.accessor('preTaxAmount', {
        header: () => <div className="text-right">Tiền hàng</div>,
        cell: (info) => (
          <div className="text-right font-mono tabular-nums text-xs text-slate-600">
            {info.getValue() !== undefined ? formatCurrency(info.getValue()) : '—'}
          </div>
        ),
      }),
      columnHelper.accessor('totalAmount', {
        header: () => <div className="text-right">Tổng thanh toán</div>,
        cell: (info) => (
          <div className="text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
            {formatCurrency(info.getValue())}
          </div>
        ),
      }),
      columnHelper.accessor('sourceFileName', {
        header: 'Nguồn PDF',
        cell: (info) => {
          const pages = info.row.original.sourcePages;
          const isMulti = pages && pages.length > 1;
          return (
            <div className="max-w-[170px]">
              <div
                className="text-xs text-slate-600 truncate"
                title={info.getValue()}
              >
                {info.getValue()}
              </div>
              {pages && pages.length > 0 && (
                <div className="mt-0.5">
                  <Badge tone={isMulti ? 'brand' : 'neutral'}>
                    {isMulti && <Layers className="w-3 h-3" />}
                    {isMulti ? `Trang ${pages[0]}–${pages[pages.length - 1]}` : `Trang ${pages[0]}`}
                  </Badge>
                </div>
              )}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: () => <div className="text-right">Thao tác</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => onEdit(row.original)}
              title="Chỉnh sửa hoá đơn"
              className="p-1.5 rounded border border-transparent text-slate-500 hover:text-[#0F3D5E] hover:bg-slate-100 hover:border-slate-200 cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Xóa hoá đơn số ${row.original.invoiceNumber} khỏi danh sách?`
                  )
                ) {
                  onDelete([row.original.id]);
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    next.delete(row.original.id);
                    return next;
                  });
                }
              }}
              title="Xóa hoá đơn"
              className="p-1.5 rounded border border-transparent text-slate-500 hover:text-red-700 hover:bg-red-50 hover:border-red-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        ),
      }),
    ],
    [allVisibleSelected, selectedIds, toggleSelect, toggleSelectAll, onEdit, onDelete]
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 20,
      },
    },
  });

  const filteredTotal = useMemo(
    () => filteredData.reduce((sum, inv) => sum + inv.totalAmount, 0),
    [filteredData]
  );

  const handleBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (window.confirm(`Xác nhận xóa ${ids.length} hoá đơn đã chọn?`)) {
      onDelete(ids);
      setSelectedIds(new Set());
    }
  };

  const handleBulkShiftMonth = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || !bulkTargetMonth) return;
    onBulkChangeMonth(ids, bulkTargetMonth);
    setSelectedIds(new Set());
    setBulkTargetMonth('');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo số hoá đơn, tên người mua, MST, tên file..."
            className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F3D5E] focus:ring-1 focus:ring-[#0F3D5E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="text-xs text-slate-600 px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200">
            <span>{filteredData.length} hoá đơn</span>
            <span className="mx-1.5 text-slate-300">|</span>
            <strong className="font-mono tabular-nums text-slate-900">
              {formatCurrency(filteredTotal)}
            </strong>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={filteredData.length === 0}
            onClick={() => exportInvoicesToExcel(filteredData, selectedMonthLabel)}
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="px-4 py-2.5 border-b border-[#BFD5E5] bg-[#EDF4F8] flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-medium text-[#0F3D5E]">
            Đã chọn {selectedIds.size} hoá đơn
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-[#0F3D5E]" strokeWidth={1.75} />
              <span className="text-slate-700">Chuyển sang kỳ:</span>
              <input
                type="month"
                value={bulkTargetMonth}
                onChange={(e) => setBulkTargetMonth(e.target.value)}
                className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-mono text-slate-800"
              />
              <Button
                variant="secondary"
                size="sm"
                disabled={!bulkTargetMonth}
                onClick={handleBulkShiftMonth}
              >
                Áp dụng
              </Button>
            </div>
            <span className="text-slate-300">|</span>
            <Button variant="danger" size="sm" onClick={handleBulkDelete}>
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              Xóa đã chọn
            </Button>
          </div>
        </div>
      )}

      {/* Data Table */}
      {filteredData.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" strokeWidth={1.75} />}
          title={
            searchQuery
              ? 'Không tìm thấy hoá đơn phù hợp'
              : 'Chưa có hoá đơn nào trong kỳ này'
          }
          description={
            searchQuery
              ? 'Thử thay đổi từ khóa tìm kiếm hoặc chọn "Tất cả các tháng" ở góc trên bên phải.'
              : 'Kéo thả file PDF hoá đơn lên khu vực phía trên để hệ thống tự động bóc tách số hoá đơn, tên người mua và tổng tiền.'
          }
          actions={
            !searchQuery && (
              <Button variant="primary" size="sm" onClick={onRequestUpload}>
                Tải PDF hoá đơn ngay
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr
                    key={hg.id}
                    className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600"
                  >
                    {hg.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      return (
                        <th
                          key={header.id}
                          onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                          className={`py-2.5 px-3.5 whitespace-nowrap select-none ${
                            canSort ? 'cursor-pointer hover:text-slate-900' : ''
                          }`}
                        >
                          <div className="inline-flex items-center gap-1 w-full">
                            <span className="flex-1">
                              {flexRender(header.column.columnDef.header, header.getContext())}
                            </span>
                            {canSort && (
                              <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-200">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`transition-colors ${
                      selectedIds.has(row.original.id)
                        ? 'bg-[#EDF4F8]/50'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="py-2.5 px-3.5 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {table.getPageCount() > 1 && (
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
              <span>
                Trang <strong>{table.getState().pagination.pageIndex + 1}</strong> /{' '}
                {table.getPageCount()}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Trước
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                >
                  Sau
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
