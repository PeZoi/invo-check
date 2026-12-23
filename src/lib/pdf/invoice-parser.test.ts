import { describe, expect, it } from 'vitest';
import type { ExtractedPdfPage } from './extractor';
import { parsePagesIntoDraftInvoices } from './invoice-parser';

describe('parsePagesIntoDraftInvoices', () => {
  it('trích xuất chính xác hoá đơn GTGT MISA MeInvoice 1 trang (mẫu song ngữ)', () => {
    const pages: ExtractedPdfPage[] = [
      {
        pageNumber: 1,
        lines: [
          'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\tKý hiệu (記號): 1C26TSY',
          'Bản thể hiện của hóa đơn điện tử\tSố (發票編號): 00009395',
          'Ngày (日) 22 tháng (月) 10 năm (年) 2026',
          'Đơn vị bán hàng (公司名稱): CÔNG TY CỔ PHẦN VAN SHIN YI',
          'Mã số thuế (稅號): 3600745497',
          'Họ tên người mua hàng (客戶名稱):',
          'Tên đơn vị (單位名稱): CÔNG TY TNHH ĐẦU TƯ PHÁT TRIỂN H&M',
          'Mã số thuế (稅號): 6300379125',
          'STT\tTên hàng hóa, dịch vụ\tĐơn Vị Tính\tSố lượng\tĐơn giá\tThành tiền',
          '1\tVan bướm mặt bích tay gạt DN150\tCái\t1\t3.112.900\t3.112.900',
          'Cộng tiền hàng (金額小計):\t12.538.400',
          'Thuế suất GTGT (稅率): 8 %\tTiền thuế GTGT (增值稅金額):\t1.003.072',
          'Tổng tiền thanh toán (應付總額):\t13.541.472',
        ],
        fullText: '',
      },
    ];

    const drafts = parsePagesIntoDraftInvoices(pages, {
      sourceFileName: '00009395.pdf',
      fileIndex: 0,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].invoiceNumber).toBe('00009395');
    expect(drafts[0].invoiceSymbol).toBe('1C26TSY');
    expect(drafts[0].invoiceDate).toBe('2026-10-22');
    expect(drafts[0].buyerName).toBe('CÔNG TY TNHH ĐẦU TƯ PHÁT TRIỂN H&M');
    expect(drafts[0].buyerTaxCode).toBe('6300379125');
    expect(drafts[0].preTaxAmount).toBe(12538400);
    expect(drafts[0].vatAmount).toBe(1003072);
    expect(drafts[0].totalAmount).toBe(13541472);
    expect(drafts[0].sourcePages).toEqual([1]);
    expect(drafts[0].confidence).toBe('high');
  });

  it('gom chính xác file PDF 3 trang chứa 2 hoá đơn (HĐ 1 tràn 2 trang có ô Số trống ở trang 2/2)', () => {
    const pages: ExtractedPdfPage[] = [
      {
        pageNumber: 1,
        lines: [
          'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\tKý hiệu (記號): 1C26TSY',
          'Bản thể hiện của hóa đơn điện tử\tSố (發票編號): 00009412',
          'Ngày (日) 18 tháng (月) 12 năm (年) 2026',
          'Đơn vị bán hàng: CÔNG TY CỔ PHẦN VAN SHIN YI',
          'Mã số thuế: 3600745497',
          'Họ tên người mua hàng:',
          'Tên đơn vị (單位名稱): CÔNG TY CỔ PHẦN TM XD PHƯỚC THUẬN',
          'Mã số thuế (稅號): 0313001717',
          '1\tVan cổng ty chìm DN100\tCái\t10\t5.053.600\t50.536.000',
          'Mã tra cứu hóa đơn: ABC123\t1/2',
        ],
        fullText: '',
      },
      {
        pageNumber: 2,
        lines: [
          'Tiep theo trang truoc - trang 2/2',
          'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\tKý hiệu (記號): 1C26TSY',
          'Bản thể hiện của hóa đơn điện tử\tSố (發票編號):',
          'Ngày (日) 18 tháng (月) 12 năm (年) 2026',
          'Tên đơn vị (單位名稱): CÔNG TY CỔ PHẦN TM XD PHƯỚC THUẬN',
          'Mã số thuế (稅號): 0313001717',
          'Cộng tiền hàng (金額小計):\t50.536.000',
          'Thuế suất GTGT: 8 %\tTiền thuế GTGT (增值稅金額):\t4.042.880',
          'Tổng tiền thanh toán (應付總額):\t54.578.880',
        ],
        fullText: '',
      },
      {
        pageNumber: 3,
        lines: [
          'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\tKý hiệu (記號): 1C26TSY',
          'Bản thể hiện của hóa đơn điện tử\tSố (發票編號): 00009413',
          'Ngày (日) 19 tháng (月) 12 năm (年) 2026',
          'Tên đơn vị (單位名稱): CÔNG TY TNHH CƠ ĐIỆN TIÊN DƯƠNG',
          'Mã số thuế (稅號): 0312119044',
          'Cộng tiền hàng:\t35.800.700',
          'Tiền thuế GTGT:\t2.864.056',
          'Tổng tiền thanh toán:\t38.664.756',
        ],
        fullText: '',
      },
    ];

    const drafts = parsePagesIntoDraftInvoices(pages, {
      sourceFileName: 'gop_3_trang.pdf',
      fileIndex: 0,
    });

    expect(drafts).toHaveLength(2);

    // Hoá đơn 1: gom trang [1, 2]
    expect(drafts[0].invoiceNumber).toBe('00009412');
    expect(drafts[0].buyerName).toBe('CÔNG TY CỔ PHẦN TM XD PHƯỚC THUẬN');
    expect(drafts[0].preTaxAmount).toBe(50536000);
    expect(drafts[0].totalAmount).toBe(54578880);
    expect(drafts[0].sourcePages).toEqual([1, 2]);

    // Hoá đơn 2: trang [3]
    expect(drafts[1].invoiceNumber).toBe('00009413');
    expect(drafts[1].buyerName).toBe('CÔNG TY TNHH CƠ ĐIỆN TIÊN DƯƠNG');
    expect(drafts[1].totalAmount).toBe(38664756);
    expect(drafts[1].sourcePages).toEqual([3]);
  });

  it('fallback sang Họ tên người mua hàng khi Tên đơn vị để trống và cảnh báo trùng số HĐ', () => {
    const pages: ExtractedPdfPage[] = [
      {
        pageNumber: 1,
        lines: [
          'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\tSố: 00001001',
          'Họ tên người mua hàng: NGUYỄN VĂN A',
          'Tên đơn vị:',
          'Tổng cộng tiền thanh toán: 2.500.000',
        ],
        fullText: '',
      },
    ];

    const drafts = parsePagesIntoDraftInvoices(pages, {
      sourceFileName: 'ban_le.pdf',
      fileIndex: 0,
      existingNormalizedNumbers: new Set(['1001']),
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].buyerName).toBe('NGUYỄN VĂN A');
    expect(drafts[0].totalAmount).toBe(2500000);
    expect(drafts[0].warnings.some((w) => w.includes('đã tồn tại'))).toBe(true);
  });

  it('bắt chính xác Số hoá đơn và Ký hiệu khi khoảng cách cột tách tab giữa Số, (發票編號): và 00009395', () => {
    const pages: ExtractedPdfPage[] = [
      {
        pageNumber: 1,
        lines: [
          'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\tKý hiệu\t(記號):\t1C26TSY',
          'Bản thể hiện của hóa đơn điện tử\tSố\t(發票編號):\t00009395',
          'Ngày (日) 22 tháng (月) 10 năm (年) 2026',
          'Đơn vị bán hàng (公司名稱): CÔNG TY CỔ PHẦN VAN SHIN YI',
          'Tên đơn vị (單位名稱):\tCÔNG TY TNHH ĐẦU TƯ PHÁT TRIỂN H&M',
          'Tổng tiền thanh toán (應付總額):\t13.541.472',
        ],
        fullText: '',
      },
    ];

    const drafts = parsePagesIntoDraftInvoices(pages, {
      sourceFileName: 'Hoa_don_dien_tu.pdf',
      fileIndex: 0,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].invoiceNumber).toBe('00009395');
    expect(drafts[0].invoiceSymbol).toBe('1C26TSY');
    expect(drafts[0].buyerName).toBe('CÔNG TY TNHH ĐẦU TƯ PHÁT TRIỂN H&M');
    expect(drafts[0].totalAmount).toBe(13541472);
  });
});
