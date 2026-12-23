'use client';

import React, { useRef, useState } from 'react';
import { FileUp, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/components/ui/Button';

interface PdfDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  isProcessing: boolean;
  progressText?: string;
}

export function PdfDropzone({
  onFilesSelected,
  isProcessing,
  progressText,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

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
        'rounded-xl border-2 border-dashed px-6 py-8 transition-all text-center',
        isDragging
          ? 'border-[#B45309] bg-[#FEF7EC]'
          : 'border-[#CFC7B8] bg-white hover:border-[#102A43]/50 hover:bg-[#FAF9F5]',
        isProcessing && 'opacity-85 pointer-events-none'
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      <div className="mx-auto w-12 h-12 rounded-xl bg-[#0F1C2E] text-[#FCD34D] flex items-center justify-center mb-3.5 shadow-[0_4px_12px_rgba(15,28,46,0.2)]">
        {isProcessing ? (
          <Loader2 className="w-5 h-5 animate-spin" strokeWidth={2} />
        ) : (
          <FileUp className="w-5 h-5" strokeWidth={1.85} />
        )}
      </div>

      {isProcessing ? (
        <div>
          <p className="text-sm font-bold text-[#101828]">
            Đang đọc và phân tách hoá đơn PDF...
          </p>
          <p className="text-xs text-[#667085] mt-1">{progressText || 'Vui lòng chờ trong giây lát'}</p>
        </div>
      ) : (
        <>
          <p className="text-[15px] font-semibold text-[#101828] tracking-tight">
            Kéo thả file hoá đơn PDF vào đây hoặc chọn từ máy tính
          </p>
          <p className="text-xs text-[#667085] mt-1.5 max-w-xl mx-auto leading-relaxed">
            Hỗ trợ tải nhiều file cùng lúc, tự động tách nhiều hoá đơn trong cùng một file và gom
            đúng các hoá đơn bị tràn nhiều trang (ví dụ trang 1/2, trang 2/2).
          </p>
          <div className="mt-5">
            <Button
              variant="primary"
              size="md"
              onClick={() => inputRef.current?.click()}
            >
              <FileUp className="w-4 h-4" strokeWidth={1.85} />
              Chọn file PDF
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
