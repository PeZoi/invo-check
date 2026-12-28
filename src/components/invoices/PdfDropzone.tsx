'use client';

import React, { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FileUp } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/components/ui/Button';

interface PdfDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  isProcessing: boolean;
  progressText?: string;
  /** Khi đã có hoá đơn: thu thành thanh 72px để nhường chỗ bảng lên trên */
  compact?: boolean;
}

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Hình thu nhỏ trang hoá đơn với vạch quét 1.2s lặp đến khi đọc xong */
function PdfScanIndicator({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative overflow-hidden rounded-[6px] border border-ledger-border bg-surface shrink-0 flex flex-col justify-between p-1.5',
        size === 'sm' ? 'w-10 h-10' : 'w-12 h-14 mx-auto mb-3.5'
      )}
    >
      <div className="space-y-1">
        <div className="h-1 w-3/5 rounded-full bg-line-strong" />
        <div className="h-1 w-4/5 rounded-full bg-line" />
        <div className="h-1 w-2/3 rounded-full bg-line" />
      </div>
      <div className="h-1 w-1/2 self-end rounded-full bg-ledger/40" />
      <div className="animate-pdf-scan absolute inset-x-0 top-0 h-1.5 bg-ledger/80 shadow-[0_0_8px_rgba(15,92,69,0.55)]" />
    </div>
  );
}

/** Viền nét đứt SVG chạy vòng 1s khi kéo file vào */
function MarchingBorder({ active }: { active: boolean }) {
  if (!active) return null;
  return (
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
  );
}

export function PdfDropzone({
  onFilesSelected,
  isProcessing,
  progressText,
  compact = false,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const prefersReduced = useReducedMotion();

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const pdfFiles = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfFiles.length > 0) {
      onFilesSelected(pdfFiles);
    }
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  if (compact) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!isProcessing) handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          'relative min-h-[72px] rounded-[12px] border border-dashed px-4 py-3 transition-colors flex flex-wrap items-center justify-between gap-3',
          isDragging
            ? 'border-transparent bg-ledger-soft/65'
            : 'border-line-strong bg-surface hover:border-ledger/70',
          isProcessing && 'opacity-90 pointer-events-none'
        )}
      >
        <MarchingBorder active={isDragging} />
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div className="flex items-center gap-3 min-w-0">
          {isProcessing ? (
            <PdfScanIndicator size="sm" />
          ) : (
            <motion.div
              animate={isDragging && !prefersReduced ? { y: -6 } : { y: 0 }}
              transition={{ duration: 0.2, ease: LEDGER_EASE }}
              className="w-10 h-10 rounded-[8px] bg-ledger-soft text-ledger border border-ledger-border flex items-center justify-center shrink-0"
            >
              <FileUp className="w-4 h-4" strokeWidth={1.9} />
            </motion.div>
          )}
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-ink truncate">
              {isProcessing
                ? 'Đang quét hoá đơn PDF...'
                : 'Kéo thả file PDF vào bất kỳ đâu trên trang hoặc chọn từ máy'}
            </div>
            <div className="text-[12px] text-muted truncate">
              {isProcessing
                ? progressText || 'Đang phân tách các trang...'
                : 'Tự tách nhiều hoá đơn, gom hoá đơn tràn trang và lấy kỳ theo ngày lập hoá đơn'}
            </div>
          </div>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={isProcessing}
        >
          <FileUp className="w-3.5 h-3.5" strokeWidth={1.9} />
          Tải thêm PDF
        </Button>
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isProcessing) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (!isProcessing) handleFiles(e.dataTransfer.files);
      }}
      className={cn(
        'relative rounded-[12px] border-2 border-dashed px-6 py-10 transition-colors text-center',
        isDragging
          ? 'border-transparent bg-ledger-soft/65'
          : 'border-line-strong bg-surface hover:border-ledger/70 hover:bg-paper/60',
        isProcessing && 'opacity-90 pointer-events-none'
      )}
    >
      <MarchingBorder active={isDragging} />
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {isProcessing ? (
        <PdfScanIndicator size="md" />
      ) : (
        <motion.div
          animate={isDragging && !prefersReduced ? { y: -6 } : { y: 0 }}
          transition={{ duration: 0.22, ease: LEDGER_EASE }}
          className="mx-auto w-12 h-12 rounded-[12px] bg-sidebar-bg text-sidebar-fg flex items-center justify-center mb-3.5"
        >
          <FileUp className="w-5 h-5" strokeWidth={1.9} />
        </motion.div>
      )}

      {isProcessing ? (
        <div>
          <p className="app-card-title">Đang quét và phân tách hoá đơn PDF...</p>
          <p className="app-subtext mt-1">{progressText || 'Vui lòng chờ trong giây lát'}</p>
        </div>
      ) : (
        <>
          <p className="app-card-title">
            Kéo thả file hoá đơn PDF vào đây hoặc chọn từ máy tính
          </p>
          <p className="app-subtext mt-1.5 max-w-xl mx-auto">
            Hỗ trợ tải nhiều file cùng lúc, tự động tách nhiều hoá đơn trong cùng một file, gom
            đúng hoá đơn tràn nhiều trang và tự xếp kỳ theo ngày lập hoá đơn.
          </p>
          <div className="mt-5">
            <Button
              variant="primary"
              size="md"
              onClick={() => inputRef.current?.click()}
            >
              <FileUp className="w-4 h-4" strokeWidth={1.9} />
              Chọn file PDF
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
