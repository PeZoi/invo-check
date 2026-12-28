'use client';

import React, { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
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
  const prefersReduced = useReducedMotion();

  const handleFile = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="bg-surface border border-line rounded-[12px] shadow-[0_1px_2px_rgb(20_33_28/0.04)] overflow-hidden">
      <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="app-card-title">Bước 1 · Nạp file Excel kế toán &amp; chọn Sheet</h2>
          <p className="app-subtext mt-0.5">
            Đang đối chiếu với{' '}
            <strong className="font-mono text-ink">{myInvoiceCount} hoá đơn</strong> của bạn trong{' '}
            <strong className="text-ink">{formatAccountingMonth(accountingMonth)}</strong>.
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
              Đổi file khác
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
              'relative rounded-[12px] border-2 border-dashed px-6 py-10 text-center transition-colors',
              isDragging
                ? 'border-transparent bg-ledger-soft/60'
                : 'border-line-strong bg-paper/70 hover:border-ledger/70 hover:bg-paper'
            )}
          >
            {isDragging && (
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full rounded-[12px]"
                preserveAspectRatio="none"
              >
                <rect
                  x="1"
                  y="1"
                  width="calc(100% - 2px)"
                  height="calc(100% - 2px)"
                  rx="11"
                  ry="11"
                  fill="none"
                  stroke="#0F5C45"
                  strokeWidth="2"
                  strokeDasharray="8 6"
                  className="animate-dash-march"
                />
              </svg>
            )}
            <motion.div
              animate={isDragging && !prefersReduced ? { y: -6 } : { y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-12 h-12 rounded-[12px] bg-sidebar-bg text-sidebar-fg flex items-center justify-center mb-3.5"
            >
              <FileSpreadsheet className="w-5 h-5" strokeWidth={1.85} />
            </motion.div>
            <p className="app-card-title">
              Kéo thả file Excel tổng hợp của kế toán (.xlsx, .xls) vào đây
            </p>
            <p className="app-subtext mt-1.5 max-w-lg mx-auto">
              Hỗ trợ file nhiều sheet theo tháng (như 092026, 102026…). Ngay sau khi tải lên, hộp
              thoại chọn Sheet sẽ tự gợi ý đúng sheet của kỳ đang chọn.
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
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-[12px] border border-line bg-paper">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[8px] bg-sidebar-bg text-sidebar-fg flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" strokeWidth={1.85} />
              </div>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-ink truncate" title={fileName}>
                  {fileName}
                </div>
                <div className="text-[13px] text-muted mt-0.5">
                  Tổng cộng <span className="font-mono">{sheetCount}</span> sheet trong file
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedSheet ? (
                <div className="flex items-center gap-2">
                  <span className="text-[13px] text-muted">Sheet đang mở:</span>
                  <Badge tone="brand" className="font-mono text-[12px] px-2.5 py-1">
                    {selectedSheet}
                  </Badge>
                </div>
              ) : (
                <Badge tone="warning">Chưa chọn sheet</Badge>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
