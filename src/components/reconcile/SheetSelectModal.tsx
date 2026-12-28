'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CornerDownLeft, FileSpreadsheet, Search, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { groupSheetsByYear } from '@/lib/excel/reader';
import { cn } from '@/lib/utils/cn';
import { formatAccountingMonth, normalizeVietnamese } from '@/lib/utils/format';

interface SheetSelectModalProps {
  open: boolean;
  onClose: () => void;
  fileName: string;
  accountingMonth: string;
  sheetNames: string[];
  selectedSheet: string | null;
  suggestedSheet: string | null;
  onSelectSheet: (sheetName: string) => void;
}

export function SheetSelectModal({
  open,
  onClose,
  fileName,
  accountingMonth,
  sheetNames,
  selectedSheet,
  suggestedSheet,
  onSelectSheet,
}: SheetSelectModalProps) {
  const [search, setSearch] = useState('');
  const [focusedIndex, setFocusedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filteredSheetNames = useMemo(() => {
    const q = normalizeVietnamese(search);
    if (!q) return sheetNames;
    return sheetNames.filter((name) => normalizeVietnamese(name).includes(q));
  }, [sheetNames, search]);

  const grouped = useMemo(
    () => groupSheetsByYear(filteredSheetNames, suggestedSheet),
    [filteredSheetNames, suggestedSheet]
  );

  // Danh sách phẳng theo đúng thứ tự hiển thị để điều hướng bàn phím mượt mà
  // Dùng key riêng cho mục gợi ý và danh sách đầy đủ để không trùng index khi 102026 hiện ở cả hai chỗ
  const flatItems = useMemo(() => {
    const list: Array<{ navKey: string; sheetName: string }> = [];
    if (grouped.suggested) {
      list.push({ navKey: `suggested::${grouped.suggested}`, sheetName: grouped.suggested });
    }
    for (const g of grouped.yearGroups) {
      for (const s of g.sheets) {
        list.push({ navKey: `list::${s.name}`, sheetName: s.name });
      }
    }
    for (const s of grouped.otherSheets) {
      list.push({ navKey: `list::${s}`, sheetName: s });
    }
    return list;
  }, [grouped]);

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    flatItems.forEach((item, idx) => map.set(item.navKey, idx));
    return map;
  }, [flatItems]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    const initialIdx =
      selectedSheet && sheetNames.includes(selectedSheet)
        ? Math.max(0, flatItems.findIndex((i) => i.sheetName === selectedSheet))
        : 0;
    setFocusedIndex(initialIdx);
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setFocusedIndex((prev) =>
      flatItems.length === 0 ? 0 : Math.min(prev, flatItems.length - 1)
    );
  }, [flatItems.length]);

  useEffect(() => {
    if (!open || !containerRef.current) return;
    const activeBtn = containerRef.current.querySelector<HTMLElement>(
      `[data-sheet-idx="${focusedIndex}"]`
    );
    activeBtn?.scrollIntoView({ block: 'nearest' });
  }, [focusedIndex, open]);

  const handlePick = (sheet: string) => {
    onSelectSheet(sheet);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (flatItems.length === 0) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % flatItems.length);
      return;
    }

    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      return;
    }

    if (e.key === 'Home') {
      e.preventDefault();
      setFocusedIndex(0);
      return;
    }

    if (e.key === 'End') {
      e.preventDefault();
      setFocusedIndex(flatItems.length - 1);
      return;
    }

    if (e.key === 'Enter' && flatItems[focusedIndex]) {
      e.preventDefault();
      handlePick(flatItems[focusedIndex].sheetName);
    }
  };

  const renderSheetButton = (sheet: string, ymLabel?: string) => {
    const idx = indexMap.get(`list::${sheet}`) ?? -1;
    const isSelected = selectedSheet === sheet;
    const isFocused = idx === focusedIndex;
    const isSuggested = grouped.suggested === sheet;

    return (
      <button
        key={sheet}
        type="button"
        data-sheet-idx={idx}
        onMouseEnter={() => setFocusedIndex(idx)}
        onClick={() => handlePick(sheet)}
        className={cn(
          'flex items-center justify-between gap-2 px-3 py-2.5 rounded-[8px] border text-left transition-colors cursor-pointer',
          isSelected
            ? 'bg-sidebar-bg text-sidebar-fg border-sidebar-bg'
            : isFocused
              ? 'bg-ledger-soft text-ink border-ledger ring-2 ring-ledger/20'
              : isSuggested
                ? 'bg-ledger-soft/45 text-ink border-ledger-border hover:border-ledger'
                : 'bg-surface text-ink border-line hover:border-ink/40 hover:bg-paper'
        )}
      >
        <div className="min-w-0">
          <div className="font-mono text-[13px] font-medium truncate" title={sheet}>
            {sheet}
          </div>
          {ymLabel && (
            <div
              className={cn(
                'text-[11px] truncate',
                isSelected ? 'text-sidebar-fg/75' : 'text-muted'
              )}
            >
              {formatAccountingMonth(ymLabel)}
            </div>
          )}
        </div>
        {isSelected ? (
          <Check className="w-4 h-4 shrink-0 text-lime" strokeWidth={2.25} />
        ) : isFocused ? (
          <CornerDownLeft className="w-3.5 h-3.5 shrink-0 text-ledger" strokeWidth={2} />
        ) : null}
      </button>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chọn Sheet để đối chiếu"
      subtitle={`File: ${fileName} (${sheetNames.length} sheet) · Kỳ đang chọn: ${formatAccountingMonth(accountingMonth)}`}
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
            <span>
              Hiển thị <strong className="text-ink font-mono">{filteredSheetNames.length}</strong> /{' '}
              <span className="font-mono">{sheetNames.length}</span> sheet
            </span>
            <span className="hidden sm:inline text-line-strong">·</span>
            <span className="hidden sm:inline">Dùng phím mũi tên &amp; Enter để chọn nhanh</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      <div className="space-y-4" onKeyDown={handleKeyDown}>
        {/* Ô tìm kiếm sheet */}
        <div className="relative">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.85}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setFocusedIndex(0);
            }}
            placeholder="Tìm nhanh tên sheet (ví dụ: 102026, T09, TongHop)..."
            className="w-full h-10 pl-9 pr-3 rounded-[8px] border border-line-strong bg-paper text-[14px] text-ink placeholder:text-muted/65 focus:bg-surface focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
          />
        </div>

        {/* Nội dung nhóm sheet */}
        <div ref={containerRef} className="space-y-5 max-h-[54vh] overflow-y-auto pr-1">
          {filteredSheetNames.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-muted border border-line rounded-[12px] bg-paper">
              Không tìm thấy sheet nào khớp với từ khóa &ldquo;{search}&rdquo;.
            </div>
          ) : (
            <>
              {/* 1. Ô Gợi ý cho kỳ này lên đầu (độc lập với danh sách đầy đủ bên dưới) */}
              {grouped.suggested && (
                <section aria-label="Gợi ý cho kỳ này" className="space-y-2">
                  <div className="flex items-center gap-1.5 app-col-head text-ledger">
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Gợi ý cho kỳ này ({formatAccountingMonth(accountingMonth)})</span>
                  </div>
                  {(() => {
                    const sheet = grouped.suggested!;
                    const idx = indexMap.get(`suggested::${sheet}`) ?? 0;
                    const isSelected = selectedSheet === sheet;
                    const isFocused = idx === focusedIndex;
                    return (
                      <button
                        type="button"
                        data-sheet-idx={idx}
                        onMouseEnter={() => setFocusedIndex(idx)}
                        onClick={() => handlePick(sheet)}
                        className={cn(
                          'w-full flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[12px] border text-left transition-colors cursor-pointer',
                          isSelected
                            ? 'bg-ledger-solid text-[#FFFDF8] border-ledger-solid'
                            : isFocused
                              ? 'bg-ledger-soft border-ledger ring-2 ring-ledger/20 text-ink'
                              : 'bg-ledger-soft/70 border-ledger-border hover:border-ledger text-ink'
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={cn(
                              'w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0',
                              isSelected ? 'bg-white/15 text-[#FFFDF8]' : 'bg-ledger-solid text-[#FFFDF8]'
                            )}
                          >
                            <FileSpreadsheet className="w-4 h-4" strokeWidth={1.9} />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[15px] font-semibold truncate">
                                {sheet}
                              </span>
                              <Badge
                                tone="success"
                                className={isSelected ? 'bg-white/20 text-[#FFFDF8] border-white/30' : ''}
                              >
                                Khớp kỳ {formatAccountingMonth(accountingMonth)}
                              </Badge>
                            </div>
                            <p
                              className={cn(
                                'text-[12px] mt-0.5',
                                isSelected ? 'text-white/80' : 'text-muted'
                              )}
                            >
                              Bấm hoặc nhấn Enter để chọn sheet này
                            </p>
                          </div>
                        </div>
                        {isSelected ? (
                          <Check className="w-4 h-4 shrink-0 text-lime" strokeWidth={2.5} />
                        ) : (
                          <span className="text-[13px] font-semibold text-ledger shrink-0 inline-flex items-center gap-1">
                            Chọn ngay
                            <CornerDownLeft className="w-3.5 h-3.5" strokeWidth={2} />
                          </span>
                        )}
                      </button>
                    );
                  })()}
                </section>
              )}

              {/* 2. Các sheet còn lại nhóm theo năm (mới nhất trước) */}
              {grouped.yearGroups.map((group) => (
                <section key={group.year} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-line pb-1">
                    <span className="app-col-head text-ink font-mono">Năm {group.year}</span>
                    <span className="text-[12px] text-muted font-mono">
                      {group.sheets.length} sheet
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {group.sheets.map((item) => renderSheetButton(item.name, item.ym))}
                  </div>
                </section>
              ))}

              {/* 3. Sheet không phải tháng vào nhóm Khác */}
              {grouped.otherSheets.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-line pb-1">
                    <span className="app-col-head">Khác</span>
                    <span className="text-[12px] text-muted font-mono">
                      {grouped.otherSheets.length} sheet
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {grouped.otherSheets.map((name) => renderSheetButton(name))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
