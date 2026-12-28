'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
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
  AlignJustify,
  ArrowUpDown,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Layers,
  Pencil,
  Rows3,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Invoice } from '@/types/invoice';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { exportInvoicesToExcel } from '@/lib/storage/backup';
import {
  formatAccountingMonth,
  formatCurrency,
  formatDateDisplay,
  formatDateTimeDisplay,
  normalizeVietnamese,
  truncateMiddleFileName,
} from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface InvoiceTableProps {
  invoices: Invoice[];
  selectedMonthLabel: string;
  recentlyAddedIds?: Set<string>;
  onEdit: (invoice: Invoice) => void;
  onDelete: (ids: string[]) => void;
  onBulkChangeMonth: (ids: string[], targetMonth: string) => void;
  onRequestUpload: () => void;
}

const columnHelper = createColumnHelper<Invoice>();
const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function InvoiceTable({
  invoices,
  selectedMonthLabel,
  recentlyAddedIds,
  onEdit,
  onDelete,
  onBulkChangeMonth,
  onRequestUpload,
}: InvoiceTableProps) {
  const prefersReduced = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'invoiceDate', desc: true }]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [bulkTargetMonth, setBulkTargetMonth] = useState('');
  const [dense, setDense] = useState(false);

  // Xoá dòng mượt: gạch ngang rồi thu/mờ 300ms (không chặn bằng window.confirm, có Toast Hoàn tác 6s)
  const triggerAnimatedDelete = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      if (prefersReduced) {
        onDelete(ids);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.delete(id));
          return next;
        });
        return;
      }

      setDeletingIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        return next;
      });

      setTimeout(() => {
        onDelete(ids);
        setDeletingIds((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.delete(id));
          return next;
        });
        setSelectedIds((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.delete(id));
          return next;
        });
      }, 300);
    },
    [onDelete, prefersReduced]
  );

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
            className="w-4 h-4 rounded border-line-strong accent-ledger cursor-pointer"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Chọn hoá đơn ${row.original.invoiceNumber}`}
            checked={selectedIds.has(row.original.id)}
            onClick={(e) => e.stopPropagation()}
            onChange={() => toggleSelect(row.original.id)}
            className="w-4 h-4 rounded border-line-strong accent-ledger cursor-pointer"
          />
        ),
      }),
      columnHelper.accessor((row) => row.invoiceDate || '', {
        id: 'invoiceDate',
        header: 'Ngày hoá đơn',
        cell: (info) => {
          const val = info.getValue();
          return (
            <div>
              <div className="font-mono tabular-nums text-[13px] text-ink font-medium whitespace-nowrap">
                {val ? formatDateDisplay(val) : 'Chưa có'}
              </div>
              {!dense && (
                <div className="text-[11px] text-muted mt-0.5 whitespace-nowrap">
                  {formatAccountingMonth(info.row.original.accountingMonth)}
                </div>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor('addedAt', {
        header: 'Ngày thêm',
        cell: (info) => (
          <div className="font-mono tabular-nums text-[12px] text-muted whitespace-nowrap">
            {formatDateTimeDisplay(info.getValue())}
          </div>
        ),
      }),
      columnHelper.accessor('invoiceNumber', {
        header: 'Số hoá đơn',
        cell: (info) => (
          <div>
            <div className="font-mono tabular-nums text-[14px] font-semibold text-ink whitespace-nowrap">
              {info.getValue()}
            </div>
            {!dense && info.row.original.invoiceSymbol && (
              <div className="font-mono text-[11px] text-muted mt-0.5">
                {info.row.original.invoiceSymbol}
              </div>
            )}
          </div>
        ),
      }),
      columnHelper.accessor('buyerName', {
        header: 'Tên người mua / Đơn vị',
        cell: (info) => (
          <div className="max-w-[300px]">
            <div
              className="text-[14px] font-medium text-ink truncate leading-snug"
              title={info.getValue() || undefined}
            >
              {info.getValue() || '—'}
            </div>
            {!dense && (info.row.original.buyerTaxCode || info.row.original.note) && (
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[12px] text-muted">
                {info.row.original.buyerTaxCode && (
                  <span className="font-mono">MST: {info.row.original.buyerTaxCode}</span>
                )}
                {info.row.original.note && (
                  <span className="truncate max-w-[180px]" title={info.row.original.note}>
                    · {info.row.original.note}
                  </span>
                )}
              </div>
            )}
          </div>
        ),
      }),
      columnHelper.accessor('preTaxAmount', {
        header: () => <div className="text-right">Trước VAT</div>,
        cell: (info) => (
          <div className="text-right font-mono tabular-nums text-[13px] text-muted whitespace-nowrap">
            {info.getValue() !== undefined ? formatCurrency(info.getValue()) : '—'}
          </div>
        ),
      }),
      columnHelper.accessor('totalAmount', {
        header: () => <div className="text-right">Tổng sau VAT</div>,
        cell: (info) => (
          <div className="text-right font-mono tabular-nums text-[14px] font-semibold text-ink whitespace-nowrap">
            {formatCurrency(info.getValue())}
          </div>
        ),
      }),
      columnHelper.accessor('sourceFileName', {
        header: 'Nguồn PDF',
        cell: (info) => {
          const fullName = info.getValue();
          const pages = info.row.original.sourcePages;
          const isMulti = pages && pages.length > 1;
          return (
            <div className="max-w-[190px]">
              <div
                className="text-[13px] text-muted font-mono whitespace-nowrap"
                title={fullName}
              >
                {truncateMiddleFileName(fullName, 22)}
              </div>
              {!dense && pages && pages.length > 0 && (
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
          <div
            className="flex items-center justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onEdit(row.original)}
              title="Mở ngăn chi tiết & sửa hoá đơn"
              aria-label={`Sửa hoá đơn ${row.original.invoiceNumber}`}
              className="p-1.5 rounded-[8px] border border-transparent text-muted hover:text-ledger hover:bg-ledger-soft hover:border-ledger-border cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>
            <button
              type="button"
              onClick={() => triggerAnimatedDelete([row.original.id])}
              title="Xóa hoá đơn (có Hoàn tác)"
              aria-label={`Xoá hoá đơn ${row.original.invoiceNumber}`}
              className="p-1.5 rounded-[8px] border border-transparent text-muted hover:text-stamp hover:bg-stamp-soft hover:border-stamp-border cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>
          </div>
        ),
      }),
    ],
    [
      allVisibleSelected,
      dense,
      selectedIds,
      toggleSelect,
      toggleSelectAll,
      onEdit,
      triggerAnimatedDelete,
    ]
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
        pageSize: 25,
      },
    },
  });

  const filteredTotal = useMemo(
    () => filteredData.reduce((sum, inv) => sum + inv.totalAmount, 0),
    [filteredData]
  );

  const selectedInvoices = useMemo(
    () => invoices.filter((inv) => selectedIds.has(inv.id)),
    [invoices, selectedIds]
  );

  const handleBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    triggerAnimatedDelete(ids);
  };

  const handleBulkShiftMonth = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || !bulkTargetMonth) return;
    onBulkChangeMonth(ids, bulkTargetMonth);
    setSelectedIds(new Set());
    setBulkTargetMonth('');
  };

  const handleBulkExport = () => {
    if (selectedInvoices.length === 0) return;
    exportInvoicesToExcel(selectedInvoices, `${selectedMonthLabel}-da-chon`);
  };

  return (
    <>
      <div className="bg-surface border border-line rounded-[12px] shadow-[0_1px_2px_rgb(20_33_28/0.04)] overflow-hidden">
        {/* Toolbar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.8}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm số hoá đơn, khách hàng, MST, tên file..."
              aria-label="Tìm kiếm hoá đơn"
              className="w-full h-10 sm:h-9 pl-9 pr-8 rounded-[8px] border border-line-strong bg-paper text-[14px] text-ink placeholder:text-muted/65 transition-colors focus:bg-surface focus:outline-none focus:border-ledger"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xoá từ khoá"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="text-[13px] text-muted px-3 py-1.5 rounded-[8px] bg-paper border border-line">
              <span className="font-mono text-ink font-medium">{filteredData.length}</span> HĐ
              <span className="mx-2 text-line-strong">|</span>
              <strong className="font-mono tabular-nums text-ink">
                {formatCurrency(filteredTotal)}
              </strong>
            </div>

            {/* Chuyển chế độ dòng 52px / gọn 40px */}
            <button
              type="button"
              onClick={() => setDense((v) => !v)}
              title={dense ? 'Chuyển sang dòng chuẩn (52px)' : 'Chuyển sang chế độ gọn (40px)'}
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[8px] border border-line-strong bg-surface hover:bg-paper text-[12px] font-medium text-ink cursor-pointer transition-colors"
            >
              {dense ? (
                <>
                  <Rows3 className="w-3.5 h-3.5 text-ledger" strokeWidth={1.85} />
                  <span>Gọn 40px</span>
                </>
              ) : (
                <>
                  <AlignJustify className="w-3.5 h-3.5 text-muted" strokeWidth={1.85} />
                  <span>Chuẩn 52px</span>
                </>
              )}
            </button>

            <Button
              variant="secondary"
              size="sm"
              disabled={filteredData.length === 0}
              onClick={() => exportInvoicesToExcel(filteredData, selectedMonthLabel)}
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.85} />
              Xuất Excel
            </Button>
          </div>
        </div>

        {/* Data Table / Empty State */}
        {filteredData.length === 0 ? (
          <EmptyState
            icon={<FileText className="w-5 h-5" strokeWidth={1.8} />}
            title={
              searchQuery
                ? 'Không tìm thấy hoá đơn phù hợp'
                : 'Chưa có hoá đơn nào trong kỳ này'
            }
            description={
              searchQuery
                ? 'Thử thay đổi từ khóa tìm kiếm hoặc chọn "Tất cả các tháng" ở góc trên bên phải.'
                : 'Kéo thả file PDF hoá đơn vào vùng phía trên để hệ thống tự bóc tách số hoá đơn, ngày lập, tên người mua và tổng tiền.'
            }
            actions={
              !searchQuery && (
                <Button variant="primary" size="md" onClick={onRequestUpload}>
                  Tải PDF hoá đơn ngay
                </Button>
              )
            }
          />
        ) : (
          <>
            {/* Bảng desktop (md+): dòng chuẩn 52px / gọn 40px, bấm dòng mở ngăn 560px */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id} className="bg-paper border-b border-line app-col-head">
                      {hg.headers.map((header) => {
                        const canSort = header.column.getCanSort();
                        return (
                          <th
                            key={header.id}
                            onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                            className={cn(
                              'py-3 px-3.5 whitespace-nowrap select-none',
                              canSort && 'cursor-pointer hover:text-ink'
                            )}
                          >
                            <div className="inline-flex items-center gap-1 w-full">
                              <span className="flex-1">
                                {flexRender(header.column.columnDef.header, header.getContext())}
                              </span>
                              {canSort && (
                                <ArrowUpDown className="w-3 h-3 text-muted shrink-0" />
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-line">
                  {table.getRowModel().rows.map((row, rowIdx) => {
                    const isDeleting = deletingIds.has(row.original.id);
                    const isRecent = Boolean(recentlyAddedIds?.has(row.original.id));
                    return (
                      <motion.tr
                        key={row.id}
                        initial={
                          isRecent && !prefersReduced
                            ? { opacity: 0, y: -16, scale: 0.98 }
                            : false
                        }
                        animate={
                          isDeleting
                            ? { opacity: 0, scaleY: 0.72 }
                            : { opacity: 1, y: 0, scale: 1, scaleY: 1 }
                        }
                        transition={
                          isDeleting
                            ? { duration: prefersReduced ? 0 : 0.28, ease: LEDGER_EASE }
                            : {
                                duration: prefersReduced ? 0 : 0.45,
                                delay: isRecent && !prefersReduced ? Math.min(rowIdx, 6) * 0.09 : 0,
                                ease: LEDGER_EASE,
                              }
                        }
                        onClick={() => {
                          if (!isDeleting) onEdit(row.original);
                        }}
                        className={cn(
                          'transition-colors cursor-pointer origin-top',
                          dense ? 'h-[40px]' : 'h-[52px]',
                          isDeleting
                            ? 'bg-stamp-soft/70 line-through decoration-stamp decoration-2 text-stamp'
                            : selectedIds.has(row.original.id)
                              ? 'bg-ledger-soft/45'
                              : isRecent
                                ? 'bg-ledger-soft/35 hover:bg-paper/80'
                                : 'hover:bg-paper/80'
                        )}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td
                            key={cell.id}
                            className={cn('px-3.5 align-middle', dense ? 'py-1.5' : 'py-2.5')}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Danh sách card trên mobile (< md) — không cuộn ngang ở 360px */}
            <div className="md:hidden divide-y divide-line">
              {table.getRowModel().rows.map((row) => {
                const inv = row.original;
                const isSelected = selectedIds.has(inv.id);
                return (
                  <div
                    key={inv.id}
                    onClick={() => onEdit(inv)}
                    className={cn(
                      'p-4 space-y-2 transition-colors cursor-pointer',
                      isSelected ? 'bg-ledger-soft/40' : 'hover:bg-paper/60'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          aria-label={`Chọn hoá đơn ${inv.invoiceNumber}`}
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelect(inv.id)}
                          className="w-4 h-4 rounded border-line-strong accent-ledger cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-mono tabular-nums text-[15px] font-semibold text-ink">
                            #{inv.invoiceNumber}
                          </div>
                          <div className="text-[12px] text-muted">
                            HĐ: {inv.invoiceDate ? formatDateDisplay(inv.invoiceDate) : 'Chưa có'} ·{' '}
                            {formatAccountingMonth(inv.accountingMonth)}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums text-[15px] font-semibold text-ink">
                          {formatCurrency(inv.totalAmount)}
                        </div>
                      </div>
                    </div>

                    <div className="text-[14px] font-medium text-ink truncate">
                      {inv.buyerName || '—'}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[12px] text-muted">
                      <span className="font-mono truncate" title={inv.sourceFileName}>
                        {truncateMiddleFileName(inv.sourceFileName, 24)}
                      </span>
                      <span className="font-mono shrink-0">
                        Thêm: {formatDateTimeDisplay(inv.addedAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {table.getPageCount() > 1 && (
              <div className="px-4 sm:px-5 py-3 border-t border-line bg-paper flex items-center justify-between text-[13px] text-muted">
                <span>
                  Trang{' '}
                  <strong className="font-mono text-ink">
                    {table.getState().pagination.pageIndex + 1}
                  </strong>{' '}
                  / <span className="font-mono">{table.getPageCount()}</span>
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

      {/* Thanh hành động nổi khi chọn nhiều dòng: đổi kỳ, xuất Excel, xoá */}
      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Hành động hàng loạt cho hoá đơn đã chọn"
          className="fixed bottom-[76px] lg:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-24px)] max-w-3xl rounded-[12px] border border-white/15 bg-sidebar-bg text-sidebar-fg px-4 py-3 shadow-[0_18px_40px_-8px_rgb(20_33_28/0.45)] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-[6px] bg-ledger-solid text-[#FFFDF8] font-mono text-[12px] font-semibold">
              {selectedIds.size}
            </span>
            <span className="text-[13px] font-medium">hoá đơn đang chọn</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              aria-label="Bỏ chọn tất cả"
              className="p-1 rounded-[6px] text-sidebar-fg/65 hover:text-sidebar-fg hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-sidebar-fg/70 shrink-0" strokeWidth={1.85} />
              <input
                type="month"
                aria-label="Chọn kỳ mới cho các hoá đơn đã chọn"
                value={bulkTargetMonth}
                onChange={(e) => setBulkTargetMonth(e.target.value)}
                className="h-8 rounded-[6px] border border-white/20 bg-white/10 px-2 text-[12px] font-mono text-sidebar-fg"
              />
              <Button
                variant="primary"
                size="sm"
                disabled={!bulkTargetMonth}
                onClick={handleBulkShiftMonth}
              >
                Đổi kỳ
              </Button>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleBulkExport}
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.85} />
              Xuất Excel
            </Button>

            <Button variant="danger" size="sm" onClick={handleBulkDelete}>
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
              Xoá
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
