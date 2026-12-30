import type { ParsedExcelRow } from '@/types/reconciliation';
import type { CompactExcelRowInput } from '@/lib/data/reconciliations';

function toCompactRows(rows: ParsedExcelRow[]): CompactExcelRowInput[] {
  return rows.map((r) => ({
    excelRowNumber: r.excelRowNumber,
    invoiceNumberRaw: r.invoiceNumberRaw,
    normalizedInvoiceNo: r.normalizedInvoiceNo,
    owner: r.owner,
    secondaryOwner: r.secondaryOwner || '',
    afterVatAmount: r.afterVatAmount,
    beforeVatAmount: r.beforeVatAmount,
    customer: r.customer,
    dateText: r.dateText || '',
  }));
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Chuẩn bị payload dòng Excel gửi lên Server Action đối chiếu:
 * - Sheet nhỏ (<= 250 dòng): gửi trực tiếp mảng rút gọn (không kèm displayMatrix).
 * - Sheet lớn (> 250 dòng): nén gzip bằng CompressionStream (Web Streams API)
 *   để giảm 80-90% dung lượng request.
 */
export async function prepareExcelRowsPayload(rows: ParsedExcelRow[]): Promise<{
  rows?: CompactExcelRowInput[];
  rowsGzipBase64?: string;
}> {
  const compact = toCompactRows(rows);

  if (
    compact.length > 250 &&
    typeof CompressionStream !== 'undefined' &&
    typeof Blob !== 'undefined'
  ) {
    try {
      const jsonStr = JSON.stringify(compact);
      const stream = new Blob([jsonStr]).stream().pipeThrough(new CompressionStream('gzip'));
      const compressedBuf = await new Response(stream).arrayBuffer();
      return {
        rowsGzipBase64: uint8ToBase64(new Uint8Array(compressedBuf)),
      };
    } catch {
      return { rows: compact };
    }
  }

  return { rows: compact };
}
