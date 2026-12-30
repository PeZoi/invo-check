'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Check,
  Loader2,
  Search,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import type { AmountCompareMode } from '@/types/invoice';
import type { ExcelColumnMapping, ParsedSheetData } from '@/types/reconciliation';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select, type SelectOption } from '@/components/ui/Select';
import { cn } from '@/lib/utils/cn';
import { normalizeVietnamese } from '@/lib/utils/format';

interface ColumnMappingPanelProps {
  sheetData: ParsedSheetData;
  selectedOwners: string[];
  defaultOwners?: string[];
  onChangeSelectedOwners: (owners: string[]) => void;
  onSaveDefaultOwners: (owners: string[]) => void;
  onChangeMapping: (patch: Partial<ExcelColumnMapping>) => void;
  compareMode: AmountCompareMode;
  onChangeCompareMode: (mode: AmountCompareMode) => void;
  checkAmountMismatch: boolean;
  onToggleCheckAmount: (checked: boolean) => void;
  onProceedToResults?: () => void;
  showProceedActions?: boolean;
  highlightOwnerPicker?: boolean;
  proceedLabel?: string;
  proceedNotice?: React.ReactNode;
  isRunning?: boolean;
}

export function ColumnMappingPanel({
  sheetData,
  selectedOwners,
  defaultOwners = [],
  onChangeSelectedOwners,
  onSaveDefaultOwners,
  onChangeMapping,
  compareMode,
  onChangeCompareMode,
  checkAmountMismatch,
  onToggleCheckAmount,
  onProceedToResults,
  showProceedActions = false,
  highlightOwnerPicker = false,
  proceedLabel,
  proceedNotice,
  isRunning = false,
}: ColumnMappingPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState('');

  // Đếm số dòng trên sheet cho từng tên KD và sắp xếp giảm dần theo số dòng
  const ownersWithCounts = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const row of sheetData.rows) {
      if (!row.owner) continue;
      countMap.set(row.owner, (countMap.get(row.owner) || 0) + 1);
    }
    return sheetData.uniqueOwners
      .map((name) => ({
        name,
        count: countMap.get(name) || 0,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));
  }, [sheetData.rows, sheetData.uniqueOwners]);

  const filteredOwners = useMemo(() => {
    const q = normalizeVietnamese(ownerSearch);
    if (!q) return ownersWithCounts;
    return ownersWithCounts.filter((o) => normalizeVietnamese(o.name).includes(q));
  }, [ownersWithCounts, ownerSearch]);

  const isMatchesDefault = useMemo(() => {
    if (selectedOwners.length === 0 || defaultOwners.length === 0) return false;
    const a = new Set(selectedOwners.map(normalizeVietnamese));
    const b = new Set(defaultOwners.map(normalizeVietnamese));
    if (a.size !== b.size) return false;
    for (const x of a) {
      if (!b.has(x)) return false;
    }
    return true;
  }, [selectedOwners, defaultOwners]);

  const toggleOwner = (owner: string) => {
    if (selectedOwners.includes(owner)) {
      onChangeSelectedOwners(selectedOwners.filter((o) => o !== owner));
    } else {
      onChangeSelectedOwners([...selectedOwners, owner]);
    }
  };

  const handleSaveDefault = () => {
    onSaveDefaultOwners(selectedOwners);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const columnOptions: SelectOption[] = [
    { value: '', label: '— Không dùng —' },
    ...sheetData.headers.map((header, idx) => ({
      value: String(idx),
      label: `Cột ${idx + 1}: ${header}`,
    })),
  ];

  const renderColSelect = (
    label: string,
    value: number | null,
    onChange: (col: number | null) => void,
    required = false
  ) => (
    <div>
      <div className="text-[12px] font-medium text-ink mb-1">
        {label} {required && <span className="text-stamp">*</span>}
      </div>
      <Select
        size="sm"
        value={value === null ? '' : String(value)}
        onChange={(val) =>
          onChange(val === '' ? null : Number.parseInt(val, 10))
        }
        options={columnOptions}
        ariaLabel={label}
        searchPlaceholder="Tìm tên cột..."
      />
    </div>
  );

  return (
    <div
      className={cn(
        'bg-surface border rounded-[12px] shadow-[0_1px_2px_rgb(20_33_28/0.04)] overflow-hidden transition-all',
        highlightOwnerPicker
          ? 'border-stamp ring-2 ring-stamp/25'
          : 'border-line'
      )}
    >
      <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="app-card-title">Bước 2 · Chọn tên KD của bạn trên Excel</h2>
          <Badge tone="neutral">
            Sheet {sheetData.sheetName} · {sheetData.rows.length} dòng
          </Badge>
          <Badge tone="brand">Header: Dòng {sheetData.mapping.headerRowIndex + 1}</Badge>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.85} />
          {showAdvanced ? 'Ẩn ánh xạ cột' : 'Chỉnh dòng tiêu đề & cột'}
        </Button>
      </div>

      <div className="p-5 space-y-5">
        {/* Khu vực chọn Tên KD có ô tìm kiếm, ghi nhớ lựa chọn & đếm số dòng */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
              <UserCheck className="w-4 h-4 text-ledger shrink-0" strokeWidth={1.9} />
              <span>
                Tên trong cột{' '}
                <strong className="font-semibold text-ink">
                  {sheetData.mapping.ownerCol !== null
                    ? `"${sheetData.headers[sheetData.mapping.ownerCol]}"`
                    : '(Chưa ánh xạ cột KD)'}
                </strong>
              </span>
              {isMatchesDefault && (
                <Badge tone="success" className="text-[11px]">
                  Đã ghi nhớ mặc định
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedOwners.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedOwners([])}
                    className="text-[13px] text-muted hover:text-ink underline cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                  <Button variant="secondary" size="sm" onClick={handleSaveDefault}>
                    <BookmarkCheck className="w-3.5 h-3.5 text-ledger" strokeWidth={1.9} />
                    {savedNotice ? 'Đã ghi nhớ!' : 'Ghi nhớ cho lần sau'}
                  </Button>
                </>
              )}
            </div>
          </div>

          {ownersWithCounts.length > 0 ? (
            <div className="space-y-3">
              {/* Ô tìm tên KD */}
              <div className="relative max-w-sm">
                <Search
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.8}
                />
                <input
                  type="text"
                  value={ownerSearch}
                  onChange={(e) => setOwnerSearch(e.target.value)}
                  placeholder={`Tìm nhanh trong ${ownersWithCounts.length} tên KD...`}
                  aria-label="Tìm tên nhân viên kinh doanh"
                  className="w-full h-10 pl-9 pr-8 rounded-[8px] border border-line-strong bg-paper text-[14px] text-ink placeholder:text-muted/65 focus:bg-surface focus:outline-none focus:border-ledger focus:ring-2 focus:ring-ledger/15"
                />
                {ownerSearch && (
                  <button
                    type="button"
                    onClick={() => setOwnerSearch('')}
                    aria-label="Xoá tìm kiếm tên KD"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Danh sách tên KD kèm số dòng */}
              {filteredOwners.length === 0 ? (
                <p className="text-[13px] text-muted py-2">
                  Không tìm thấy tên KD nào khớp với &ldquo;{ownerSearch}&rdquo;.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-52 overflow-y-auto pr-1">
                  {filteredOwners.map(({ name, count }) => {
                    const active = selectedOwners.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleOwner(name)}
                        aria-pressed={active}
                        className={cn(
                          'inline-flex items-center gap-2 h-9 px-3 rounded-[8px] border text-[13px] font-medium transition-colors cursor-pointer',
                          active
                            ? 'bg-ledger-solid text-[#FFFDF8] border-ledger-solid'
                            : 'bg-paper text-ink border-line-strong hover:bg-surface hover:border-ledger'
                        )}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-lime shrink-0" strokeWidth={2.5} />}
                        <span>{name}</span>
                        <span
                          className={cn(
                            'font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-[6px]',
                            active
                              ? 'bg-surface/18 text-surface'
                              : 'bg-surface-subtle text-muted'
                          )}
                        >
                          {count} dòng
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-amber bg-amber-soft border border-amber-border rounded-[8px] p-3">
              Không tìm thấy tên nhân viên ở cột chủ sở hữu hiện tại. Bấm &ldquo;Chỉnh dòng tiêu đề
              &amp; cột&rdquo; để chọn đúng cột nhân viên/KD.
            </p>
          )}

          <p className="text-[13px] text-muted">
            Chọn tên của bạn (có thể chọn nhiều) để phát hiện hoá đơn bị kế toán ghi nhầm sang
            người khác hoặc dư trên Excel.
          </p>
        </div>

        {/* Chế độ kiểm tra tiền */}
        <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <label className="inline-flex items-center gap-2 cursor-pointer text-ink font-medium">
            <input
              type="checkbox"
              checked={checkAmountMismatch}
              onChange={(e) => onToggleCheckAmount(e.target.checked)}
              className="w-4 h-4 rounded border-line-strong accent-ledger cursor-pointer"
            />
            Kiểm tra lệch số tiền giữa PDF và Excel
          </label>

          {checkAmountMismatch && (
            <div className="inline-flex items-center rounded-[8px] border border-line bg-paper p-0.5">
              <button
                type="button"
                onClick={() => onChangeCompareMode('after_vat')}
                className={cn(
                  'px-3 py-1.5 rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer',
                  compareMode === 'after_vat'
                    ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(20_33_28/0.08)]'
                    : 'text-muted hover:text-ink'
                )}
              >
                Sau VAT (Tổng thanh toán)
              </button>
              <button
                type="button"
                onClick={() => onChangeCompareMode('before_vat')}
                className={cn(
                  'px-3 py-1.5 rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer',
                  compareMode === 'before_vat'
                    ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(20_33_28/0.08)]'
                    : 'text-muted hover:text-ink'
                )}
              >
                Trước VAT
              </button>
            </div>
          )}
        </div>

        {/* Panel cấu hình ánh xạ cột nâng cao */}
        {showAdvanced && (
          <div className="pt-4 border-t border-line bg-paper -mx-5 px-5 py-4 space-y-3">
            <div className="text-[13px] font-semibold text-ink">
              Cấu hình dòng tiêu đề &amp; ánh xạ cột thủ công
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-ink mb-1">
                  Dòng tiêu đề (1-based)
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, Math.min(sheetData.displayMatrix.length, 50))}
                  value={sheetData.mapping.headerRowIndex + 1}
                  onChange={(e) => {
                    const rowNum = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(rowNum) && rowNum >= 1) {
                      onChangeMapping({ headerRowIndex: rowNum - 1 });
                    }
                  }}
                  className="w-full h-9 sm:h-8 rounded-[8px] border border-line-strong bg-surface px-2.5 text-[13px] font-mono text-ink focus:outline-none focus:border-ledger"
                />
              </div>

              {renderColSelect(
                'Cột Số hoá đơn',
                sheetData.mapping.invoiceNumberCol,
                (col) => onChangeMapping({ invoiceNumberCol: col }),
                true
              )}

              {renderColSelect(
                'Cột Chủ sở hữu (KD)',
                sheetData.mapping.ownerCol,
                (col) => onChangeMapping({ ownerCol: col })
              )}

              {renderColSelect(
                'Cột Giá trị sau VAT',
                sheetData.mapping.afterVatCol,
                (col) => onChangeMapping({ afterVatCol: col })
              )}

              {renderColSelect(
                'Cột Giá trị trước VAT',
                sheetData.mapping.beforeVatCol,
                (col) => onChangeMapping({ beforeVatCol: col })
              )}

              {renderColSelect(
                'Cột Khách hàng',
                sheetData.mapping.customerCol,
                (col) => onChangeMapping({ customerCol: col })
              )}

              {renderColSelect(
                'Cột Ngày hoá đơn',
                sheetData.mapping.dateCol,
                (col) => onChangeMapping({ dateCol: col })
              )}
            </div>
          </div>
        )}

        {/* Thanh hành động chuyển sang Bước 3 */}
        {showProceedActions && onProceedToResults && (
          <div className="pt-4 border-t border-line space-y-3">
            {proceedNotice}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-muted">
                {selectedOwners.length > 0 ? (
                  <>
                    Đã chọn:{' '}
                    <strong className="text-ink">{selectedOwners.join(', ')}</strong>. Sẵn sàng đối
                    chiếu đầy đủ nhầm người, thiếu, lệch tiền và dư trên Excel.
                  </>
                ) : (
                  <>
                    Chưa chọn tên KD — bạn nên chọn tên để kiểm tra hoá đơn bị ghi nhầm sang người
                    khác.
                  </>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={selectedOwners.length > 0 ? 'primary' : 'secondary'}
                  size="md"
                  disabled={isRunning}
                  onClick={onProceedToResults}
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang đối chiếu trên máy chủ...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {proceedLabel ||
                          (selectedOwners.length > 0
                            ? 'Xác nhận & chạy đối chiếu'
                            : 'Chạy đối chiếu (chưa lọc KD)')}
                      </span>
                      <ArrowRight className="w-4 h-4" strokeWidth={1.85} />
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
