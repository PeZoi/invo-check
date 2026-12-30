import type { Invoice } from '@/types/invoice';
import type { ReconciliationSummarySnapshot } from '@/types/reconciliation';

/**
 * Dữ liệu giả viết cứng trong code cho chế độ xem trước của khách (mục 13).
 * Tuyệt đối KHÔNG truy vấn database khi người dùng chưa đăng nhập.
 */
export const MOCK_PREVIEW_INVOICES: Invoice[] = [
  {
    id: 'preview-inv-1',
    invoiceNumber: '00009395',
    invoiceSymbol: '1C26TSY',
    sellerTaxCode: '0312345678',
    buyerName: 'CÔNG TY TNHH THƯƠNG MẠI MINH PHÁT',
    buyerTaxCode: '0314567890',
    preTaxAmount: 11574074,
    vatAmount: 925926,
    totalAmount: 12500000,
    invoiceDate: '2026-12-04',
    addedAt: '2026-12-05T08:15:00.000Z',
    accountingMonth: '2026-12',
    sourceFileName: 'hoa-don-thang-12.pdf',
    sourcePages: [1],
    createdAt: '2026-12-05T08:15:00.000Z',
    updatedAt: '2026-12-05T08:15:00.000Z',
  },
  {
    id: 'preview-inv-2',
    invoiceNumber: '00009396',
    invoiceSymbol: '1C26TSY',
    sellerTaxCode: '0312345678',
    buyerName: 'CÔNG TY CP XÂY DỰNG HƯNG THỊNH',
    buyerTaxCode: '0319876543',
    preTaxAmount: 7796296,
    vatAmount: 623704,
    totalAmount: 8420000,
    invoiceDate: '2026-12-09',
    addedAt: '2026-12-10T09:20:00.000Z',
    accountingMonth: '2026-12',
    sourceFileName: 'hoa-don-thang-12.pdf',
    sourcePages: [2],
    createdAt: '2026-12-10T09:20:00.000Z',
    updatedAt: '2026-12-10T09:20:00.000Z',
  },
  {
    id: 'preview-inv-3',
    invoiceNumber: '00009397',
    invoiceSymbol: '1C26TSY',
    sellerTaxCode: '0312345678',
    buyerName: 'CÔNG TY TNHH THIẾT BỊ PHƯƠNG NAM',
    buyerTaxCode: '0312223344',
    preTaxAmount: 4796296,
    vatAmount: 383704,
    totalAmount: 5180000,
    invoiceDate: '2026-12-16',
    addedAt: '2026-12-17T14:10:00.000Z',
    accountingMonth: '2026-12',
    sourceFileName: 'hoa-don-thang-12.pdf',
    sourcePages: [3],
    createdAt: '2026-12-17T14:10:00.000Z',
    updatedAt: '2026-12-17T14:10:00.000Z',
  },
  {
    id: 'preview-inv-4',
    invoiceNumber: '00009398',
    invoiceSymbol: '1C26TSY',
    sellerTaxCode: '0312345678',
    buyerName: 'CÔNG TY TNHH VẬT TƯ TOÀN CẦU',
    buyerTaxCode: '0317778899',
    preTaxAmount: 3472222,
    vatAmount: 277778,
    totalAmount: 3750000,
    invoiceDate: '2026-12-22',
    addedAt: '2026-12-23T10:05:00.000Z',
    accountingMonth: '2026-12',
    sourceFileName: 'hoa-don-thang-12.pdf',
    sourcePages: [4],
    createdAt: '2026-12-23T10:05:00.000Z',
    updatedAt: '2026-12-23T10:05:00.000Z',
  },
];

export const MOCK_PREVIEW_HISTORY: ReconciliationSummarySnapshot[] = [
  {
    id: 'preview-rec-1',
    accountingMonth: '2026-12',
    excelFileName: 'bang-ke-doanh-so-122026.xlsx',
    sheetName: '122026',
    selectedOwners: ['AN'],
    checkedAt: '2026-12-28T16:30:00.000Z',
    counts: {
      totalMyInvoices: 4,
      matched: 3,
      wrongOwner: 0,
      amountMismatch: 1,
      missingInExcel: 0,
      extraInExcel: 0,
      duplicateInExcel: 0,
    },
    myTotalAmount: 29850000,
    excelOwnerTotalAmount: 29670000,
  },
];

export interface PreviewRibbonRow {
  id: string;
  invoiceNo: string;
  buyer: string;
  pdfAmount: string;
  excelOwner: string;
  excelAmount: string;
  status: 'matched' | 'amount_mismatch';
  diffLabel?: string;
}

/** 3 sợi liền, 1 sợi đứt lệch 180.000đ (đúng mục 13) */
export const PREVIEW_RIBBON_ROWS: PreviewRibbonRow[] = [
  {
    id: 'pr-1',
    invoiceNo: '00009395',
    buyer: 'Cty TNHH Minh Phát',
    pdfAmount: '12.500.000 ₫',
    excelOwner: 'AN',
    excelAmount: '12.500.000 ₫',
    status: 'matched',
  },
  {
    id: 'pr-2',
    invoiceNo: '00009396',
    buyer: 'Cty CP Hưng Thịnh',
    pdfAmount: '8.420.000 ₫',
    excelOwner: 'AN',
    excelAmount: '8.240.000 ₫',
    status: 'amount_mismatch',
    diffLabel: '-180.000đ',
  },
  {
    id: 'pr-3',
    invoiceNo: '00009397',
    buyer: 'Cty TNHH Phương Nam',
    pdfAmount: '5.180.000 ₫',
    excelOwner: 'AN',
    excelAmount: '5.180.000 ₫',
    status: 'matched',
  },
  {
    id: 'pr-4',
    invoiceNo: '00009398',
    buyer: 'Cty TNHH Toàn Cầu',
    pdfAmount: '3.750.000 ₫',
    excelOwner: 'AN',
    excelAmount: '3.750.000 ₫',
    status: 'matched',
  },
];
