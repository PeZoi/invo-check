'use client';

import React, { useRef, useState } from 'react';
import { FileSpreadsheet, Layers, RefreshCw, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';
import { formatAccountingMonth } from '@/lib/utils/format';

interface ExcelUploadCardProps {
  accountingMonth: string;
  myInvoiceCount: number;
  fileName: string | null;
  sheetCount: number;
  selectedSheet: string | null;
  isLoading: boolean;
  onFileSelected: (file: File) => void;
  onOpenSheetModal: () => void;
}

export function ExcelUploadCard({
  accountingMonth,
  myInvoiceCount,
  fileName,
  sheetCount,
  selectedSheet,
  isLoading,
  onFileSelected,
  onOpenSheetModal,
}: ExcelUploadCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="bg-white border border-[#E5E0D5] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#ECE8DF] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#101828] tracking-tight">
            Tải file Excel tổng hợp của kế toán & chọn Sheet
          </h3>
          <p className="text-xs text-[#667085] mt-0.5">
            Đang đối chiếu với{' '}
            <strong className="text-[#101828]">{myInvoiceCount} hoá đơn</strong> của bạn trong{' '}
            <strong className="text-[#101828]">{formatAccountingMonth(accountingMonth)}</strong>.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.xlsm,.csv"
          className="hidden"
          onChange={(e) => handleFile(e.target.files)}
        />

        {fileName && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={onOpenSheetModal}
              disabled={isLoading}
            >
              <Layers className="w-3.5 h-3.5" strokeWidth={1.85} />
              {selectedSheet ? 'Đổi Sheet' : 'Chọn Sheet'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={isLoading}
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.85} />
              Đổi file Excel khác
            </Button>
          </div>
        )}
      </div>

      <div className="p-5">
        {!fileName ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFile(e.dataTransfer.files);
            }}
            className={cn(
              'rounded-xl border-2 border-dashed px-6 py-9 text-center transition-all',
              isDragging
                ? 'border-[#B45309] bg-[#FEF7EC]'
                : 'border-[#CFC7B8] bg-[#FAF9F5]/60 hover:border-[#102A43]/50 hover:bg-[#FAF9F5]'
            )}
          >
            <div className="mx-auto w-12 h-12 rounded-xl bg-[#0F1C2E] text-[#FCD34D] flex items-center justify-center mb-3.5 shadow-[0_4px_12px_rgba(15,28,46,0.2)]">
              <FileSpreadsheet className="w-5 h-5" strokeWidth={1.85} />
            </div>
            <p className="text-[15px] font-semibold text-[#101828] tracking-tight">
              Kéo thả file Excel kế toán (.xlsx, .xls) vào đây
            </p>
            <p className="text-xs text-[#667085] mt-1.5 max-w-lg mx-auto leading-relaxed">
              Hỗ trợ file có hàng chục sheet theo từng tháng (ví dụ 032025, 092026, 102026...). Ngay
              sau khi tải lên, hộp thoại chọn Sheet sẽ mở để bạn chọn chính xác sheet cần kiểm tra.
            </p>
            <div className="mt-5">
              <Button
                variant="primary"
                size="md"
                onClick={() => inputRef.current?.click()}
                disabled={isLoading}
              >
                <Upload className="w-4 h-4" strokeWidth={1.85} />
                {isLoading ? 'Đang đọc file Excel...' : 'Chọn file Excel kế toán'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-[#0F1C2E] text-[#FCD34D] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4.5 h-4.5" strokeWidth={1.85} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#101828] truncate">{fileName}</div>
                <div className="text-xs text-[#667085] mt-0.5">
                  Tổng cộng {sheetCount} sheet trong file Excel
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedSheet ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#667085]">Sheet đang đối chiếu:</span>
                  <Badge tone="brand" className="font-mono text-xs px-2.5 py-1 font-semibold">
                    {selectedSheet}
                  </Badge>
                </div>
              ) : (
                <Badge tone="warning">
                  Chưa chọn sheet
                </Badge>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
