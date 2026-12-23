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
        'rounded-lg border-2 border-dashed bg-white px-6 py-7 transition-colors text-center',
        isDragging
          ? 'border-[#0F3D5E] bg-[#EDF4F8]/60'
          : 'border-slate-300 hover:border-slate-400',
        isProcessing && 'opacity-80 pointer-events-none'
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

      <div className="mx-auto w-10 h-10 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center text-[#0F3D5E] mb-3">
        {isProcessing ? (
          <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.75} />
        ) : (
          <FileUp className="w-5 h-5" strokeWidth={1.75} />
        )}
      </div>

      {isProcessing ? (
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Đang đọc và phân tách hoá đơn PDF...
          </p>
          <p className="text-xs text-slate-500 mt-1">{progressText || 'Vui lòng chờ trong giây lát'}</p>
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold text-slate-900">
            Kéo thả file hoá đơn PDF vào đây hoặc chọn từ máy tính
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-xl mx-auto">
            Hỗ trợ tải nhiều file cùng lúc, tự động tách nhiều hoá đơn trong cùng một file và gom
            đúng các hoá đơn bị tràn nhiều trang (ví dụ trang 1/2, trang 2/2).
          </p>
          <div className="mt-4">
            <Button
              variant="primary"
              size="md"
              onClick={() => inputRef.current?.click()}
            >
              <FileUp className="w-4 h-4" strokeWidth={1.75} />
              Chọn file PDF
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
