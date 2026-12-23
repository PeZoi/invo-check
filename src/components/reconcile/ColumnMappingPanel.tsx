'use client';

import React, { useState } from 'react';
import { BookmarkCheck, Check, SlidersHorizontal, UserCheck } from 'lucide-react';
import type { AmountCompareMode } from '@/types/invoice';
import type { ExcelColumnMapping, ParsedSheetData } from '@/types/reconciliation';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select, type SelectOption } from '@/components/ui/Select';
import { cn } from '@/lib/utils/cn';

interface ColumnMappingPanelProps {
  sheetData: ParsedSheetData;
  selectedOwners: string[];
  onChangeSelectedOwners: (owners: string[]) => void;
  onSaveDefaultOwners: (owners: string[]) => void;
  onChangeMapping: (patch: Partial<ExcelColumnMapping>) => void;
  compareMode: AmountCompareMode;
  onChangeCompareMode: (mode: AmountCompareMode) => void;
  checkAmountMismatch: boolean;
  onToggleCheckAmount: (checked: boolean) => void;
}

export function ColumnMappingPanel({
  sheetData,
  selectedOwners,
  onChangeSelectedOwners,
  onSaveDefaultOwners,
  onChangeMapping,
  compareMode,
  onChangeCompareMode,
  checkAmountMismatch,
  onToggleCheckAmount,
}: ColumnMappingPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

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
      <div className="text-[11px] font-medium text-slate-600 mb-1">
        {label} {required && <span className="text-red-600">*</span>}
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
    <div className="bg-white border border-[#E5E0D5] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#ECE8DF] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-[15px] font-semibold text-[#101828] tracking-tight">
            Chọn tên của bạn trên Excel & quy tắc đối chiếu
          </h3>
          <Badge tone="neutral">
            Sheet {sheetData.sheetName} · {sheetData.rows.length} dòng
          </Badge>
          <Badge tone="brand">
            Header: Dòng {sheetData.mapping.headerRowIndex + 1}
          </Badge>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.85} />
          {showAdvanced ? 'Ẩn cấu hình cột' : 'Chỉnh dòng tiêu đề & cột'}
        </Button>
      </div>

      <div className="p-5 space-y-5">
        {/* Khu vực chọn Tên chủ sở hữu (để phát hiện bị ghi nhầm sang người khác) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#101828]">
              <UserCheck className="w-4 h-4 text-[#B45309]" strokeWidth={1.85} />
              <span>
                Chọn tên của bạn trong cột{' '}
                <span className="text-[#102A43]">
                  {sheetData.mapping.ownerCol !== null
                    ? `"${sheetData.headers[sheetData.mapping.ownerCol]}"`
                    : '(Chưa ánh xạ cột chủ sở hữu)'}
                </span>
                :
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {selectedOwners.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedOwners([])}
                    className="text-xs text-[#667085] hover:text-[#101828] underline cursor-pointer"
                  >
                    Bỏ chọn tất cả
                  </button>
                  <Button variant="secondary" size="sm" onClick={handleSaveDefault}>
                    <BookmarkCheck className="w-3.5 h-3.5" strokeWidth={1.85} />
                    {savedNotice ? 'Đã lưu mặc định' : 'Nhớ tên cho lần sau'}
                  </Button>
                </>
              )}
            </div>
          </div>

          {sheetData.uniqueOwners.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {sheetData.uniqueOwners.map((owner) => {
                const active = selectedOwners.includes(owner);
                return (
                  <button
                    key={owner}
                    type="button"
                    onClick={() => toggleOwner(owner)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                      active
                        ? 'bg-[#102A43] text-white border-[#102A43] shadow-[0_1px_2px_rgba(16,42,67,0.18)]'
                        : 'bg-[#FAF9F5] text-[#344054] border-[#D3CCBE] hover:bg-white hover:border-[#102A43]'
                    )}
                  >
                    {active && <Check className="w-3 h-3 text-[#FCD34D]" strokeWidth={2.5} />}
                    {owner}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#92400E]">
              Không tìm thấy danh sách tên nhân viên ở cột chủ sở hữu hiện tại. Bấm &quot;Chỉnh dòng
              tiêu đề & cột&quot; để chọn đúng cột nhân viên/KD nếu file Excel có tên cột khác.
            </p>
          )}

          <p className="text-[11px] text-[#667085]">
            Khi chọn tên của bạn (có thể chọn nhiều nếu dùng chung), hệ thống sẽ kiểm tra toàn bộ
            sheet và báo đỏ ngay nếu hoá đơn bạn tải lên bị kế toán ghi sang tên người khác.
          </p>
        </div>

        {/* Chế độ kiểm tra tiền */}
        <div className="pt-4 border-t border-[#ECE8DF] flex flex-wrap items-center justify-between gap-3 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[#344054] font-medium">
            <input
              type="checkbox"
              checked={checkAmountMismatch}
              onChange={(e) => onToggleCheckAmount(e.target.checked)}
              className="rounded border-[#D3CCBE] accent-[#102A43] cursor-pointer"
            />
            Kiểm tra lệch số tiền giữa PDF và Excel
          </label>

          {checkAmountMismatch && (
            <div className="inline-flex items-center rounded-lg border border-[#E5E0D5] bg-[#F5F3EE] p-0.5">
              <button
                type="button"
                onClick={() => onChangeCompareMode('after_vat')}
                className={cn(
                  'px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                  compareMode === 'after_vat'
                    ? 'bg-white text-[#102A43] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                    : 'text-[#667085] hover:text-[#101828]'
                )}
              >
                So sánh Sau VAT (Tổng thanh toán)
              </button>
              <button
                type="button"
                onClick={() => onChangeCompareMode('before_vat')}
                className={cn(
                  'px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                  compareMode === 'before_vat'
                    ? 'bg-white text-[#102A43] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                    : 'text-[#667085] hover:text-[#101828]'
                )}
              >
                So sánh Trước VAT
              </button>
            </div>
          )}
        </div>

        {/* Panel cấu hình ánh xạ cột nâng cao (cho file Excel khác mẫu) */}
        {showAdvanced && (
          <div className="pt-4 border-t border-[#ECE8DF] bg-[#FAF9F5] -mx-5 -mb-5 p-5 space-y-3">
            <div className="text-xs font-semibold text-[#101828]">
              Cấu hình dòng tiêu đề & ánh xạ cột thủ công
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#475467] mb-1">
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
                  className="w-full h-8 rounded-lg border border-[#D3CCBE] bg-white px-2.5 text-xs font-mono text-[#101828] focus:outline-none focus:border-[#102A43]"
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
      </div>
    </div>
  );
}
