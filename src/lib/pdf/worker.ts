'use client';

import type * as PdfJsType from 'pdfjs-dist';

let pdfjsPromise: Promise<typeof PdfJsType> | null = null;

/**
 * Dynamic import pdfjs-dist chỉ tại trình duyệt và cấu hình local worker
 * tại /pdf.worker.min.mjs để tránh lỗi SSR và lỗi bundler.
 */
export async function getPdfJs(): Promise<typeof PdfJsType> {
  if (typeof window === 'undefined') {
    throw new Error('PDF.js chỉ có thể chạy ở phía trình duyệt.');
  }

  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjsLib) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      return pdfjsLib;
    });
  }

  return pdfjsPromise;
}
