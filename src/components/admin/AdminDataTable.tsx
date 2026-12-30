'use client';

import React, { useEffect, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, Download, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';

interface AdminDataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  total: number;
  page: number;
  pageSize: number;
  searchValue: string;
  searchPlaceholder?: string;
  onSearchChange: (nextSearch: string) => void;
  onPageChange: (nextPage: number) => void;
  onRowClick?: (row: TData) => void;
  onExportCsv?: () => void;
  filters?: React.ReactNode;
  emptyMessage?: string;
  isLoading?: boolean;
  getRowId?: (row: TData) => string;
  selectedRowId?: string | null;
}

/**
 * Bảng quản trị chuẩn hoá: phân trang máy chủ, dòng cao cố định 44px,
 * lọc lưu trên URL, ô tìm kiếm và nút xuất CSV.
 */
export function AdminDataTable<TData>({
  columns,
  data,
  total,
  page,
  pageSize,
  searchValue,
  searchPlaceholder = 'Tìm kiếm...',
  onSearchChange,
  onPageChange,
  onRowClick,
  onExportCsv,
  filters,
  emptyMessage = 'Không có bản ghi nào phù hợp với bộ lọc hiện tại.',
  isLoading = false,
  getRowId,
  selectedRowId,
}: AdminDataTableProps<TData>) {
  const [draftSearch, setDraftSearch] = useState(searchValue);

  useEffect(() => {
    setDraftSearch(searchValue);
  }, [searchValue]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(total, page * pageSize);

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchChange(draftSearch.trim());
  };

  return (
    <div className="space-y-3">
      {/* Thanh tìm kiếm + bộ lọc + xuất CSV */}
      <div className="flex flex-wrap items-center gap-2.5">
        <form
          onSubmit={handleSubmitSearch}
          className="relative flex items-center w-full sm:w-[280px]"
        >
          <Search className="w-4 h-4 text-muted absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={draftSearch}
            onChange={(e) => setDraftSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-9 pl-9 pr-8 rounded-[8px] border border-line bg-surface text-[13px] text-ink placeholder:text-muted/75 focus:border-ledger focus:outline-none"
          />
          {draftSearch && (
            <button
              type="button"
              aria-label="Xoá từ khoá tìm kiếm"
              onClick={() => {
                setDraftSearch('');
                onSearchChange('');
              }}
              className="absolute right-2 p-1 text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {filters}

        <div className="ml-auto flex items-center gap-2">
          <span className="font-mono text-[12px] text-muted tabular-nums">
            {total} bản ghi
          </span>
          {onExportCsv && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onExportCsv}
              disabled={data.length === 0}
            >
              <Download className="w-3.5 h-3.5" />
              Xuất CSV
            </Button>
          )}
        </div>
      </div>

      {/* Bảng dữ liệu — dòng cao 44px */}
      <div className="rounded-[12px] border border-line bg-surface overflow-hidden shadow-[0_1px_2px_rgb(20_33_28/0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-line bg-paper">
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      className="h-10 px-3.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted whitespace-nowrap"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className={cn('divide-y divide-line', isLoading && 'opacity-60')}>
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="py-12 px-4 text-center text-[13px] text-muted"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => {
                  const rowKey = getRowId ? getRowId(row.original) : row.id;
                  const isSelected = Boolean(selectedRowId && selectedRowId === rowKey);

                  return (
                    <tr
                      key={rowKey}
                      onClick={() => onRowClick?.(row.original)}
                      className={cn(
                        'h-[44px] transition-colors',
                        onRowClick && 'cursor-pointer hover:bg-paper/80',
                        isSelected && 'bg-ledger-soft/55'
                      )}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className="h-[44px] px-3.5 align-middle whitespace-nowrap"
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang phía máy chủ */}
        <div className="px-4 py-2.5 border-t border-line bg-paper flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
          <span className="font-mono tabular-nums">
            Hiển thị {startIndex}–{endIndex} / {total}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Trước
            </Button>
            <span className="px-2 font-mono tabular-nums text-ink">
              Trang {page} / {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange(page + 1)}
            >
              Sau
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
