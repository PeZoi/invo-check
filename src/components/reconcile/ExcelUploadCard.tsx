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
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Bước 1: Tải file Excel tổng hợp của kế toán & chọn Sheet
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Đang đối chiếu với{' '}
            <strong className="text-slate-800">{myInvoiceCount} hoá đơn</strong> của bạn trong{' '}
            <strong className="text-slate-800">{formatAccountingMonth(accountingMonth)}</strong>.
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
              <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
              {selectedSheet ? 'Đổi Sheet' : 'Chọn Sheet'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={isLoading}
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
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
              'rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors',
              isDragging
                ? 'border-[#0F3D5E] bg-[#EDF4F8]/60'
                : 'border-slate-300 hover:border-slate-400'
            )}
          >
            <div className="mx-auto w-10 h-10 rounded-md border border-slate-200 bg-slate-50 text-[#0F3D5E] flex items-center justify-center mb-3">
              <FileSpreadsheet className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <p className="text-sm font-semibold text-slate-900">
              Kéo thả file Excel kế toán (.xlsx, .xls) vào đây
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
              Hỗ trợ file có hàng chục sheet theo từng tháng (ví dụ 032025, 092026, 102026...). Ngay
              sau khi tải lên, hộp thoại chọn Sheet sẽ mở để bạn chọn chính xác sheet cần kiểm tra.
            </p>
            <div className="mt-4">
              <Button
                variant="primary"
                size="md"
                onClick={() => inputRef.current?.click()}
                disabled={isLoading}
              >
                <Upload className="w-4 h-4" strokeWidth={1.75} />
                {isLoading ? 'Đang đọc file Excel...' : 'Chọn file Excel kế toán'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-md border border-slate-200 bg-slate-50">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md border border-slate-200 bg-white text-[#0F3D5E] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">{fileName}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Tổng cộng {sheetCount} sheet trong file Excel
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedSheet ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Sheet đang đối chiếu:</span>
                  <Badge tone="brand" className="font-mono text-xs px-2.5 py-1">
                    {selectedSheet}
                  </Badge>
                </div>
              ) : (
                <Badge tone="warning" dot>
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
