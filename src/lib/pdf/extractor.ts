import { getPdfJs } from './worker';

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  lines: string[];
  fullText: string;
}

/**
 * Tái dựng các dòng văn bản từ danh sách TextItem theo tọa độ (x, y).
 * Các phần tử có cùng tọa độ Y (sai số <= 4pt) được gom thành 1 dòng, sắp xếp theo X tăng dần.
 * Khoảng cách ngang lớn (> 18pt) được phân tách bằng '\t' để giữ cấu trúc cột trái/phải của hoá đơn.
 */
export function reconstructLinesFromItems(items: PositionedTextItem[]): string[] {
  const valid = items.filter((item) => item.str && item.str.trim().length > 0);
  if (valid.length === 0) return [];

  // Trong hệ tọa độ PDF, Y giảm dần từ trên xuống dưới trang
  const sorted = [...valid].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 4) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{ y: number; items: PositionedTextItem[] }> = [];

  for (const item of sorted) {
    const existingRow = rows.find((row) => Math.abs(row.y - item.y) <= 4);
    if (existingRow) {
      existingRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  // Sắp xếp lại các hàng từ trên xuống dưới
  rows.sort((a, b) => b.y - a.y);

  return rows
    .map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = 0;

      for (let i = 0; i < row.items.length; i++) {
        const cur = row.items[i];
        const text = cur.str.replace(/\s+/g, ' ');
        if (i === 0) {
          line = text.trimStart();
        } else {
          const gap = cur.x - prevEnd;
          if (gap > 18) {
            line += '\t' + text.trimStart();
          } else if (gap > 1.5 && !line.endsWith(' ') && !text.startsWith(' ')) {
            line += ' ' + text.trimStart();
          } else {
            line += text;
          }
        }
        prevEnd = cur.x + Math.max(cur.width, 0);
      }

      return line.trim();
    })
    .filter((line) => line.length > 0);
}

/**
 * Đọc toàn bộ các trang của một file PDF thành cấu trúc dòng theo tọa độ.
 */
export async function extractPagesFromPdf(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<ExtractedPdfPage[]> {
  const pdfjsLib = await getPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const uint8 = new Uint8Array(arrayBuffer);

  const loadingTask = pdfjsLib.getDocument({ data: uint8 });
  const pdfDoc = await loadingTask.promise;

  try {
    const pages: ExtractedPdfPage[] = [];
    const total = pdfDoc.numPages;

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      onProgress?.(pageNum, total);
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();

      const positionedItems: PositionedTextItem[] = [];
      for (const rawItem of textContent.items) {
        if ('str' in rawItem && Array.isArray(rawItem.transform)) {
          positionedItems.push({
            str: rawItem.str,
            x: Number(rawItem.transform[4]) || 0,
            y: Number(rawItem.transform[5]) || 0,
            width: Number(rawItem.width) || 0,
            height: Number(rawItem.height) || 0,
          });
        }
      }

      const lines = reconstructLinesFromItems(positionedItems);
      pages.push({
        pageNumber: pageNum,
        lines,
        fullText: lines.join('\n'),
      });
    }

    return pages;
  } finally {
    await pdfDoc.destroy();
  }
}

/**
 * Render một trang cụ thể của file PDF lên thẻ <canvas> thông qua canvas đệm riêng biệt
 * để tránh tuyệt đối xung đột render song song (React Strict Mode / chuyển trang nhanh).
 */
export async function renderPdfPageToCanvas(
  file: File,
  pageNumber: number,
  targetCanvas: HTMLCanvasElement,
  scale = 1.35,
  signal?: AbortSignal
): Promise<void> {
  if (signal?.aborted) return;

  const pdfjsLib = await getPdfJs();
  if (signal?.aborted) return;

  const arrayBuffer = await file.arrayBuffer();
  if (signal?.aborted) return;

  const uint8 = new Uint8Array(arrayBuffer);
  const loadingTask = pdfjsLib.getDocument({ data: uint8 });
  const pdfDoc = await loadingTask.promise;

  let renderTask: ReturnType<Awaited<ReturnType<typeof pdfDoc.getPage>>['render']> | null = null;
  const onAbort = () => {
    try {
      renderTask?.cancel();
    } catch {
      // Bỏ qua nếu task đã kết thúc
    }
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    if (signal?.aborted) return;

    const safePage = Math.max(1, Math.min(pageNumber, pdfDoc.numPages));
    const page = await pdfDoc.getPage(safePage);
    if (signal?.aborted) return;

    const viewport = page.getViewport({ scale });

    // Render lên canvas đệm riêng cho mỗi lần gọi -> không bao giờ xung đột cùng 1 canvas
    const offscreen = document.createElement('canvas');
    offscreen.width = viewport.width;
    offscreen.height = viewport.height;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;

    renderTask = page.render({
      canvasContext: offCtx,
      viewport,
    });
    await renderTask.promise;

    if (signal?.aborted) return;

    const targetCtx = targetCanvas.getContext('2d');
    if (!targetCtx) return;

    targetCanvas.width = offscreen.width;
    targetCanvas.height = offscreen.height;
    targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    targetCtx.drawImage(offscreen, 0, 0);
  } catch (err) {
    // Nếu lỗi do huỷ render vì chuyển trang / unmount thì bỏ qua êm đẹp
    if (
      signal?.aborted ||
      (err instanceof Error && err.name === 'RenderingCancelledException')
    ) {
      return;
    }
    throw err;
  } finally {
    signal?.removeEventListener('abort', onAbort);
    await pdfDoc.destroy();
  }
}
