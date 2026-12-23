'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, Check, FileSpreadsheet, Search } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import { formatAccountingMonth } from '@/lib/utils/format';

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
  const [reverseOrder, setReverseOrder] = useState(true);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [open]);

  const orderedSheets = useMemo(() => {
    const base = reverseOrder ? [...sheetNames].reverse() : sheetNames;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((name) => name.toLowerCase().includes(q));
  }, [sheetNames, reverseOrder, search]);

  const handlePick = (sheet: string) => {
    onSelectSheet(sheet);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chọn Sheet để đối chiếu"
      subtitle={`File: ${fileName} (${sheetNames.length} sheet) · Kỳ đối chiếu: ${formatAccountingMonth(accountingMonth)}`}
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <span className="text-xs text-slate-500">
            Hiển thị <strong className="text-slate-800">{orderedSheets.length}</strong> /{' '}
            {sheetNames.length} sheet
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Gợi ý nhanh nếu tìm thấy sheet khớp tháng */}
        {suggestedSheet && (
          <div className="p-3.5 rounded-xl border border-[#FDE68A] bg-[#FEF7EC] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#92400E]">
              <FileSpreadsheet className="w-4 h-4 shrink-0 text-[#B45309]" strokeWidth={1.85} />
              <span>
                Phát hiện sheet khớp với <strong>{formatAccountingMonth(accountingMonth)}</strong>:{' '}
                <strong className="font-mono text-[#101828]">{suggestedSheet}</strong>
              </span>
            </div>
            <Button
              variant="accent"
              size="sm"
              onClick={() => handlePick(suggestedSheet)}
            >
              Chọn ngay {suggestedSheet}
            </Button>
          </div>
        )}

        {/* Thanh tìm kiếm & Đảo thứ tự (mới nhất lên đầu) */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nhanh tên sheet (ví dụ: 102026, 092026)..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D3CCBE] bg-[#FAF9F5] text-sm text-[#101828] placeholder:text-[#98A2B3] focus:bg-white focus:outline-none focus:border-[#102A43] focus:ring-2 focus:ring-[#102A43]/12"
            />
          </div>

          <Button
            variant="secondary"
            size="md"
            onClick={() => setReverseOrder((v) => !v)}
            title="Đảo thứ tự hiển thị danh sách sheet"
          >
            <ArrowDownUp className="w-3.5 h-3.5" strokeWidth={1.85} />
            {reverseOrder ? 'Cuối file trước' : 'Đầu file trước'}
          </Button>
        </div>

        {/* Lưới danh sách Sheet */}
        {orderedSheets.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#667085] border border-[#E5E0D5] rounded-xl bg-[#FAF9F5]">
            Không tìm thấy sheet nào khớp với từ khóa &quot;{search}&quot;.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[380px] overflow-y-auto pr-1">
            {orderedSheets.map((sheet) => {
              const isSelected = selectedSheet === sheet;
              const isSuggested = suggestedSheet === sheet;
              return (
                <button
                  key={sheet}
                  type="button"
                  onClick={() => handlePick(sheet)}
                  className={cn(
                    'flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-left transition-all cursor-pointer',
                    isSelected
                      ? 'bg-[#102A43] text-white border-[#102A43]'
                      : isSuggested
                        ? 'bg-[#FEF7EC] text-[#92400E] border-[#FDE68A] hover:border-[#B45309]'
                        : 'bg-white text-[#101828] border-[#E5E0D5] hover:border-[#102A43] hover:bg-[#FAF9F5]'
                  )}
                >
                  <span className="font-mono text-xs font-medium truncate" title={sheet}>
                    {sheet}
                  </span>
                  {isSelected ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-[#FCD34D]" strokeWidth={2.25} />
                  ) : isSuggested ? (
                    <Badge tone="warning" className="text-[10px] px-1.5 py-0 shrink-0">
                      Gợi ý
                    </Badge>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
