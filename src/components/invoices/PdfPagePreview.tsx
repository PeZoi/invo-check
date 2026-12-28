'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';
import { renderPdfPageToCanvas } from '@/lib/pdf/extractor';
import { Button } from '@/components/ui/Button';

interface PdfPagePreviewProps {
  file: File;
  pages: number[];
  onClose: () => void;
}

export function PdfPagePreview({ file, pages, onClose }: PdfPagePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageIdx, setPageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const safePages = pages.length > 0 ? pages : [1];
  const currentPageNumber = safePages[Math.min(pageIdx, safePages.length - 1)];

  useEffect(() => {
    setPageIdx(0);
  }, [file, pages]);

  useEffect(() => {
    const controller = new AbortController();
    const render = async () => {
      if (!canvasRef.current) return;
      setLoading(true);
      setError(null);
      try {
        await renderPdfPageToCanvas(
          file,
          currentPageNumber,
          canvasRef.current,
          1.2,
          controller.signal
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Không thể hiển thị trang PDF');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    render();
    return () => {
      controller.abort();
    };
  }, [file, currentPageNumber]);

  return (
    <div className="border border-line rounded-[12px] bg-paper flex flex-col overflow-hidden h-full">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-surface border-b border-line">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-ink truncate" title={file.name}>
            {file.name}
          </div>
          <div className="text-[12px] text-muted">
            Trang {currentPageNumber} ({pageIdx + 1}/{safePages.length} trang của hoá đơn)
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {safePages.length > 1 && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={pageIdx <= 0}
                onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                aria-label="Trang trước"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pageIdx >= safePages.length - 1}
                onClick={() => setPageIdx((i) => Math.min(safePages.length - 1, i + 1))}
                aria-label="Trang sau"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </>
          )}
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Đóng xem trước">
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 flex items-start justify-center relative min-h-[360px]">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-paper/80 z-10">
            <Loader2 className="w-5 h-5 animate-spin text-ledger" />
          </div>
        )}
        {error ? (
          <div className="text-[13px] text-stamp p-4 text-center">{error}</div>
        ) : (
          <canvas
            ref={canvasRef}
            className="max-w-full h-auto border border-line-strong rounded-[8px] shadow-sm bg-white"
          />
        )}
      </div>
    </div>
  );
}
