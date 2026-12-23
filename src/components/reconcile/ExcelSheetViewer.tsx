'use client';

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, Search } from 'lucide-react';
import type { ParsedSheetData, ReconciliationStatus } from '@/types/reconciliation';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { STATUS_LABELS } from '@/lib/excel/exporter';
import { normalizeVietnamese } from '@/lib/utils/format';

interface ExcelSheetViewerProps {
  sheetData: ParsedSheetData;
  excelRowStatusMap: Record<number, ReconciliationStatus>;
}

const ROW_HEIGHT = 36;
const OVERSCAN = 10;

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
  const deferredQuery = useDeferredValue(query);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);

  // Đóng fullscreen bằng phím Escape và khóa cuộn nền
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  // Theo dõi chiều cao vùng cuộn (tự cập nhật khi phóng to / thu nhỏ / resize)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateHeight = () => {
      if (el.clientHeight > 0) {
        setViewportHeight(el.clientHeight);
      }
    };
    updateHeight();

    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFullscreen]);

  // Chế độ thường hiển thị tối đa 14 cột; khi phóng to toàn màn hình hiển thị toàn bộ cột
  const visibleColCount = isFullscreen
    ? sheetData.headers.length
    : Math.min(sheetData.headers.length, 14);

  // Tính sẵn chiều rộng cột cố định để cột không bị nhảy khi cuộn ảo
  const { colWidths, totalTableWidth } = useMemo(() => {
    const fixedRowCol = 58;
    const fixedStatusCol = 148;
    const sampleStep = Math.max(1, Math.floor(sheetData.rows.length / 120));

    const widths: number[] = [];
    for (let cIdx = 0; cIdx < visibleColCount; cIdx++) {
      const headerLen = (sheetData.headers[cIdx] || '').length;
      let maxLen = headerLen;
      for (let r = 0; r < sheetData.rows.length; r += sampleStep) {
        const len = (sheetData.rows[r].displayCells[cIdx] || '').length;
        if (len > maxLen) maxLen = len;
      }

      const isNumeric =
        cIdx === sheetData.mapping.afterVatCol ||
        cIdx === sheetData.mapping.beforeVatCol;
      const isInv = cIdx === sheetData.mapping.invoiceNumberCol;
      const isCustomer = cIdx === sheetData.mapping.customerCol;

      const minW = isCustomer ? 170 : isNumeric ? 115 : isInv ? 105 : 78;
      const maxW = isCustomer ? 280 : isNumeric ? 155 : isInv ? 140 : 210;
      const estimated = Math.round(maxLen * 7.6 + 26);
      widths.push(Math.max(minW, Math.min(maxW, estimated)));
    }

    const total =
      fixedRowCol + fixedStatusCol + widths.reduce((sum, w) => sum + w, 0);
    return { colWidths: widths, totalTableWidth: total };
  }, [sheetData, visibleColCount]);

  // Chuẩn hóa chuỗi tìm kiếm sẵn 1 lần theo sheet để lọc tức thì
  const searchableRowTexts = useMemo(() => {
    return sheetData.rows.map((row) =>
      normalizeVietnamese(row.displayCells.join(' '))
    );
  }, [sheetData.rows]);

  const visibleRows = useMemo(() => {
    const q = normalizeVietnamese(deferredQuery);
    const out: typeof sheetData.rows = [];
    for (let i = 0; i < sheetData.rows.length; i++) {
      const row = sheetData.rows[i];
      if (onlyRelated && !excelRowStatusMap[row.excelRowNumber]) {
        continue;
      }
      if (q && !searchableRowTexts[i].includes(q)) {
        continue;
      }
      out.push(row);
    }
    return out;
  }, [sheetData.rows, searchableRowTexts, onlyRelated, excelRowStatusMap, deferredQuery]);

  // Đưa thanh cuộn về đầu khi thay đổi bộ lọc hoặc sheet
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [deferredQuery, onlyRelated, sheetData.sheetName]);

  const totalRows = visibleRows.length;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(totalRows, startIndex + visibleCount);

  const renderedRows = visibleRows.slice(startIndex, endIndex);
  const topSpacerHeight = startIndex * ROW_HEIGHT;
  const bottomSpacerHeight = Math.max(0, (totalRows - endIndex) * ROW_HEIGHT);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  const viewerContent = (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[60] bg-white flex flex-col'
          : 'bg-white border border-[#E5E0D5] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden'
      }
      role={isFullscreen ? 'dialog' : undefined}
      aria-modal={isFullscreen ? true : undefined}
      aria-label={isFullscreen ? `Bảng Excel gốc — Sheet ${sheetData.sheetName}` : undefined}
    >
      {isFullscreen && (
        <div className="px-5 py-3 bg-[#0F1C2E] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm font-bold tracking-tight truncate">
              Bảng Sheet Excel gốc —{' '}
              <span className="font-mono text-[#FCD34D]">{sheetData.sheetName}</span>
            </span>
            <span className="hidden sm:inline text-xs text-slate-400">
              Hiển thị đầy đủ {visibleColCount} cột · Cuộn ảo mượt · Nhấn Esc để thu nhỏ
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsFullscreen(false)}
          >
            <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.85} />
            Thu nhỏ
          </Button>
        </div>
      )}

      <div className="px-5 py-3.5 border-b border-[#ECE8DF] flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong bảng Excel..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D3CCBE] bg-[#FAF9F5] text-xs text-[#101828] placeholder:text-[#98A2B3] focus:bg-white focus:outline-none focus:border-[#102A43]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3.5 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[#344054] font-medium">
            <input
              type="checkbox"
              checked={onlyRelated}
              onChange={(e) => setOnlyRelated(e.target.checked)}
              className="rounded border-[#D3CCBE] accent-[#102A43] cursor-pointer"
            />
            Chỉ hiện dòng liên quan đến hoá đơn của tôi
          </label>
          <span className="text-[#667085] font-mono tabular-nums">
            {totalRows} / {sheetData.rows.length} dòng
          </span>
          {!isFullscreen && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsFullscreen(true)}
              title="Phóng to bảng Excel toàn màn hình"
            >
              <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.85} />
              Phóng to
            </Button>
          )}
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className={
          isFullscreen
            ? 'flex-1 overflow-auto'
            : 'overflow-auto max-h-[600px]'
        }
      >
        {totalRows === 0 ? (
          <div className="py-12 text-center text-xs text-[#667085]">
            Không có dòng nào phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          <table
            className="table-fixed text-left border-collapse text-xs"
            style={{ width: `${totalTableWidth}px`, minWidth: '100%' }}
          >
            <colgroup>
              <col style={{ width: '58px' }} />
              <col style={{ width: '148px' }} />
              {colWidths.map((w, idx) => (
                <col key={idx} style={{ width: `${w}px` }} />
              ))}
            </colgroup>
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#FAF9F5] border-b border-[#ECE8DF] text-[#475467] font-semibold">
                <th className="py-2.5 px-2.5 border-r border-[#ECE8DF] text-center">Dòng</th>
                <th className="py-2.5 px-2.5 border-r border-[#ECE8DF]">Đối chiếu</th>
                {sheetData.headers.slice(0, visibleColCount).map((h, idx) => (
                  <th
                    key={idx}
                    title={h}
                    className="py-2.5 px-2.5 border-r border-[#ECE8DF] truncate"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF]">
              {topSpacerHeight > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={visibleColCount + 2}
                    style={{ height: `${topSpacerHeight}px`, padding: 0, border: 0 }}
                  />
                </tr>
              )}

              {renderedRows.map((row) => {
                const status = excelRowStatusMap[row.excelRowNumber];
                return (
                  <tr
                    key={row.excelRowNumber}
                    style={{ height: `${ROW_HEIGHT}px` }}
                    className={status ? STATUS_ROW_BG[status] : 'bg-white hover:bg-[#FAF9F5]'}
                  >
                    <td className="px-2.5 border-r border-[#ECE8DF] text-center font-mono text-[#667085] truncate">
                      {row.excelRowNumber}
                    </td>
                    <td className="px-2.5 border-r border-[#ECE8DF]">
                      {status ? (
                        <Badge tone={STATUS_TONE[status]}>
                          {STATUS_LABELS[status]}
                        </Badge>
                      ) : (
                        <span className="text-[#D3CCBE]">—</span>
                      )}
                    </td>
                    {Array.from({ length: visibleColCount }).map((_, cIdx) => {
                      const isNumericCol =
                        cIdx === sheetData.mapping.afterVatCol ||
                        cIdx === sheetData.mapping.beforeVatCol;
                      const isInvCol = cIdx === sheetData.mapping.invoiceNumberCol;
                      const cellText = row.displayCells[cIdx] || '';
                      return (
                        <td
                          key={cIdx}
                          title={cellText}
                          className={`px-2.5 border-r border-[#ECE8DF] truncate ${
                            isNumericCol
                              ? 'text-right font-mono tabular-nums'
                              : isInvCol
                                ? 'font-mono tabular-nums font-semibold text-[#102A43]'
                                : 'text-[#344054]'
                          }`}
                        >
                          {cellText}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}

              {bottomSpacerHeight > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={visibleColCount + 2}
                    style={{ height: `${bottomSpacerHeight}px`, padding: 0, border: 0 }}
                  />
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(viewerContent, document.body);
  }

  return viewerContent;
}
