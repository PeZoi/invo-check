export type ReconciliationStatus =
  | 'matched'
  | 'amount_mismatch'
  | 'wrong_owner'
  | 'missing';

export interface SampleInvoiceRow {
  id: string;
  code: string;
  owner: string;
  invoiceLabel: string;
  invoiceAmount: number;
  invoiceAmountText: string;
  excelAmount: number | null;
  excelText: string;
  status: ReconciliationStatus;
  resultLabel: string;
  diffAmount: number;
}

export interface NavLinkItem {
  label: string;
  href: string;
}

export interface PainPointItem {
  text: string;
}

export interface HowItWorksStep {
  number: string;
  title: string;
  description: string;
  detail: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const LEDGER_EASE = [0.22, 1, 0.36, 1] as const;

export const LANDING_META = {
  siteName: 'InvoCheck',
  url: 'https://invo-check.vercel.app/',
  title: 'InvoCheck — Sổ hoá đơn & đối chiếu kế toán cuối tháng',
  description:
    'Tải hoá đơn PDF và file Excel của kế toán. InvoCheck chỉ ra hoá đơn nào thiếu, nhầm người hay lệch tiền. 30 hoá đơn và 2 lượt đối chiếu miễn phí.',
} as const;

export const NAVBAR_CONTENT = {
  brandName: 'InvoCheck',
  links: [
    { label: 'Tính năng', href: '#tinh-nang' },
    { label: 'Cách hoạt động', href: '#cach-hoat-dong' },
    { label: 'Bảng giá', href: '#bang-gia' },
    { label: 'Bảo mật', href: '#bao-mat' },
    { label: 'Câu hỏi', href: '#cau-hoi' },
  ] satisfies NavLinkItem[],
  ctaLabel: 'Vào ứng dụng',
  ctaHref: '/app',
  openMenuLabel: 'Mở menu điều hướng',
  closeMenuLabel: 'Đóng menu điều hướng',
} as const;

export const HERO_CONTENT = {
  eyebrow: 'SỔ HOÁ ĐƠN & ĐỐI CHIẾU',
  headlineLead: 'Cuối tháng,',
  headlineEmphasis: 'khớp từng đồng.',
  lead: 'Tải hoá đơn PDF và file Excel của kế toán. InvoCheck chỉ ra hoá đơn nào thiếu, nhầm người hay lệch tiền.',
  primaryCta: {
    label: 'Xem thử ứng dụng',
    href: '/app',
  },
  secondaryCta: {
    label: 'Đăng ký miễn phí',
    href: '/sign-up',
  },
  storageNote: '30 hoá đơn và 2 lượt đối chiếu miễn phí. Không cần thẻ, email không bắt buộc.',
  stage: {
    sampleBadge: 'Số liệu minh hoạ',
    ledgerHeader: 'BẢNG ĐỐI CHIẾU CUỐI THÁNG',
    pdfCard: {
      tag: 'PDF',
      fileName: 'hoa-don-thang-12.pdf',
      meta: '4 trang · 4 hoá đơn',
    },
    excelCard: {
      tag: 'XLSX',
      fileName: 'bang-ke-ke-toan.xlsx',
      meta: 'Nhiều sheet · Kế toán',
    },
    stampText: 'LỆCH 180.000đ',
    columns: {
      code: 'Mã',
      invoice: 'Theo hoá đơn',
      excel: 'Theo Excel kế toán',
      result: 'Kết quả',
    },
    totals: {
      label: 'Tổng',
      invoiceTotal: 29850000,
      invoiceTotalText: '29.850.000đ',
      excelTotal: 25920000,
      excelTotalText: '25.920.000đ',
      diffTotal: 3930000,
      diffTotalText: 'Chênh 3.930.000đ',
    },
    controls: {
      pause: 'Tạm dừng',
      resume: 'Tiếp tục',
    },
    phaseLabels: {
      intake: 'Nạp PDF & Excel',
      scanning: 'Đang đối chiếu',
      resolved: 'Đã soát 4 dòng',
      stamped: 'Phát hiện 3 mục lệch',
    },
  },
} as const;

export const VIDEO_SECTION_CONTENT = {
  id: 'video-gioi-thieu',
  eyebrow: 'XEM TRỰC QUAN · 34 GIÂY',
  title: 'Toàn bộ quy trình soát sổ trong 34 giây',
  lead: 'Xem InvoCheck tự đọc file PDF nhiều trang, xếp kỳ theo ngày lập, nối sợi chỉ đối chiếu Excel và gom sẵn tin nhắn gửi kế toán.',
  videoSrc: '/videos/invocheck-intro.mp4',
  posterSrc: '/videos/invocheck-intro-poster.jpg',
  durationLabel: '0:34',
  playButtonLabel: 'Phát video giới thiệu InvoCheck (34 giây)',
  replayLabel: 'Xem lại từ đầu',
  ctaLabel: 'Mở ứng dụng dùng ngay',
  ctaHref: '/app/invoices?upload=1',
  chapters: [
    { timeLabel: '0:00', seconds: 0, title: 'Nỗi lo cuối tháng', desc: '3 rủi ro dễ gặp khi dò tay' },
    { timeLabel: '0:05', seconds: 5.2, title: 'Đọc PDF & chống trùng', desc: 'Tự tách trang, xếp kỳ theo ngày lập' },
    { timeLabel: '0:12', seconds: 12.4, title: 'Dải nối sợi chỉ', desc: 'Phát hiện lệch tiền & nhầm KD' },
    { timeLabel: '0:22', seconds: 21.8, title: 'Gửi kế toán & chốt sổ', desc: 'Copy tin nhắn 1 chạm, tổng quan' },
  ],
} as const;

export const SAMPLE_INVOICE_ROWS: readonly SampleInvoiceRow[] = [
  {
    id: 'hd-001',
    code: 'HD-001',
    owner: 'An',
    invoiceLabel: 'HD-001 (An)',
    invoiceAmount: 12500000,
    invoiceAmountText: '12.500.000đ',
    excelAmount: 12500000,
    excelText: '12.500.000đ (An)',
    status: 'matched',
    resultLabel: 'Khớp',
    diffAmount: 0,
  },
  {
    id: 'hd-002',
    code: 'HD-002',
    owner: 'Bình',
    invoiceLabel: 'HD-002 (Bình)',
    invoiceAmount: 8200000,
    invoiceAmountText: '8.200.000đ',
    excelAmount: 8020000,
    excelText: '8.020.000đ (Bình)',
    status: 'amount_mismatch',
    resultLabel: 'Lệch 180.000đ',
    diffAmount: 180000,
  },
  {
    id: 'hd-003',
    code: 'HD-003',
    owner: 'Lan',
    invoiceLabel: 'HD-003 (Lan)',
    invoiceAmount: 5400000,
    invoiceAmountText: '5.400.000đ',
    excelAmount: 5400000,
    excelText: '5.400.000đ (Minh)',
    status: 'wrong_owner',
    resultLabel: 'Nhầm người',
    diffAmount: 0,
  },
  {
    id: 'hd-004',
    code: 'HD-004',
    owner: 'Hà',
    invoiceLabel: 'HD-004 (Hà)',
    invoiceAmount: 3750000,
    invoiceAmountText: '3.750.000đ',
    excelAmount: null,
    excelText: 'Không có',
    status: 'missing',
    resultLabel: 'Thiếu',
    diffAmount: 3750000,
  },
] as const;

/* ==========================================================================
   Dữ liệu sẵn cho Bước 2 (các section bên dưới Hero)
   ========================================================================== */

export const PAIN_POINTS: readonly PainPointItem[] = [
  { text: 'Sót hoá đơn' },
  { text: 'Lệch vài trăm nghìn' },
  { text: 'Ghi nhầm người bán' },
  { text: 'File Excel nhiều sheet' },
  { text: 'Dò tay đến khuya' },
] as const;

export const HOW_IT_WORKS_CONTENT = {
  eyebrow: 'CÁCH HOẠT ĐỘNG',
  title: 'Ba bước khép sổ cuối tháng.',
  steps: [
    {
      number: '01',
      title: 'Tải hoá đơn PDF',
      description:
        'Kéo thả file PDF một trang hoặc gộp nhiều trang. InvoCheck tách từng tờ hoá đơn để bạn rà nhanh trước khi lưu vào sổ.',
      detail: 'Hỗ trợ PDF nhiều trang, phân loại theo tháng hạch toán.',
    },
    {
      number: '02',
      title: 'Nạp file Excel kế toán',
      description:
        'Chọn file bảng kê tổng hợp của kế toán kể cả khi chia nhiều sheet theo tháng hoặc theo nhân viên kinh doanh.',
      detail: 'Đọc nhiều sheet, ánh xạ cột số hoá đơn, người bán và số tiền.',
    },
    {
      number: '03',
      title: 'Xem chỗ lệch',
      description:
        'Bảng kết quả gom toàn bộ hoá đơn thiếu, nhầm người hoặc lệch tiền lên đầu để xử lý dứt điểm trước khi chốt sổ.',
      detail:
        'Phân loại đủ 6 trạng thái như trong ứng dụng: Khớp, Nhầm người, Lệch tiền, Thiếu, Dư trên Excel và Trùng trên Excel.',
    },
  ] satisfies HowItWorksStep[],
} as const;

export const SECURITY_CONTENT = {
  eyebrow: 'BẢO MẬT & QUYỀN RIÊNG TƯ',
  title: 'Chỉ giữ những gì cần để soát sổ.',
  points: [
    {
      title: 'Tối giản thông tin tài khoản',
      description:
        'Chỉ cần username và mật khẩu. Email khôi phục là tuỳ chọn, không hỏi số điện thoại hay họ tên cá nhân.',
    },
    {
      title: 'Tách biệt dữ liệu theo tài khoản',
      description:
        'Mọi bảng dữ liệu trên máy chủ áp dụng Row Level Security — mỗi tài khoản chỉ đọc và thao tác được dữ liệu của chính mình.',
    },
    {
      title: 'Không lưu file PDF & cả sheet Excel',
      description:
        'File PDF được bóc tách ngay trên trình duyệt; máy chủ chỉ lưu các trường hoá đơn cần thiết và các dòng kết quả đối chiếu.',
    },
    {
      title: 'Chủ động xuất sao lưu & xoá dữ liệu',
      description:
        'Bạn có thể tải toàn bộ sổ ra file Excel (.xlsx), xoá dữ liệu nghiệp vụ hoặc xoá tài khoản bất cứ lúc nào trong Cài đặt.',
    },
  ],
} as const;

export interface MonthlyChartBar {
  month: string;
  value: number;
  label: string;
}

export const BENTO_CONTENT = {
  eyebrow: 'TÍNH NĂNG TRỌNG TÂM',
  title: 'Gọn như sổ giấy, nhanh như phần mềm.',
  subtitle:
    'Mỗi công cụ giải quyết đúng một việc thường làm tốn thời gian nhất khi chốt hoá đơn cuối tháng.',
  cards: {
    autoReconcile: {
      eyebrow: 'ĐỐI CHIẾU TỰ ĐỘNG',
      title: 'Phát hiện cùng lúc 3 loại sai lệch',
      description:
        'Tự động ghép số hoá đơn, đối chiếu tên người phụ trách và số tiền giữa sổ PDF của bạn với bảng Excel của kế toán.',
      sampleTag: 'Số liệu minh hoạ',
      errorRules: [
        {
          status: 'amount_mismatch',
          title: 'Lệch số tiền',
          note: 'Tổng tiền PDF khác bảng kê Excel',
        },
        {
          status: 'wrong_owner',
          title: 'Nhầm người bán',
          note: 'Ghi sai tên nhân viên phụ trách',
        },
        {
          status: 'missing',
          title: 'Thiếu hoá đơn',
          note: 'Có trên PDF nhưng không có trong Excel kế toán',
        },
      ] as const,
    },
    multiPagePdf: {
      eyebrow: 'PDF NHIỀU TRANG',
      title: 'Tách từng tờ hoá đơn từ một file gộp',
      description:
        'Thả file PDF có nhiều trang hoá đơn, xem trước từng tờ và rà số tiền ngay trước khi lưu.',
      hint: 'Rê chuột để xem các trang tách ra',
    },
    monthlyStats: {
      eyebrow: 'THỐNG KÊ NHIỀU THÁNG',
      title: 'Theo dõi doanh số theo từng kỳ tháng',
      description:
        'Gom hoá đơn theo tháng hạch toán, xem biến động doanh số nhiều tháng liền mạch trong một màn hình.',
      sampleTag: 'Minh hoạ',
      bars: [
        { month: 'T7', value: 52, label: '52 tr' },
        { month: 'T8', value: 68, label: '68 tr' },
        { month: 'T9', value: 61, label: '61 tr' },
        { month: 'T10', value: 84, label: '84 tr' },
        { month: 'T11', value: 76, label: '76 tr' },
        { month: 'T12', value: 94, label: '94 tr' },
      ] satisfies MonthlyChartBar[],
    },
    browserStorage: {
      eyebrow: 'ĐỒNG BỘ ĐA THIẾT BỊ',
      title: 'Đăng nhập máy nào cũng thấy dữ liệu',
      description:
        'Hoá đơn, quy tắc đối chiếu và lịch sử đối chiếu lưu theo tài khoản — đổi máy hay làm ở nhà đều mở lên là có ngay.',
    },
    excelBackup: {
      eyebrow: 'SAO LƯU EXCEL NHANH',
      title: 'Xuất file .xlsx chỉ với một bấm',
      description:
        'Lưu trữ riêng danh sách hoá đơn, cấu hình và lịch sử đối chiếu thành file Excel gọn gàng.',
      fileName: 'invocheck-backup.xlsx',
    },
    statusTags: {
      eyebrow: 'TRẠNG THÁI ĐỐI CHIẾU',
      title: 'Rõ trạng thái từng dòng hoá đơn',
      description:
        'Mọi trạng thái đều hiển thị cả biểu tượng và chữ rõ ràng, không phải đoán theo màu.',
    },
  },
} as const;

export const INTERACTIVE_DEMO_CONTENT = {
  eyebrow: 'THỬ SOÁT LỖI',
  title: 'Bấm một lần, thấy ngay dòng lệch.',
  subtitle:
    'Chạy thử luồng đối chiếu ngay trên bộ số liệu minh hoạ bên dưới, sau đó lọc nhanh theo từng loại lỗi.',
  sampleBadge: 'Số liệu minh hoạ',
  runButtonLabel: 'Đối chiếu ngay',
  runningButtonLabel: 'Đang quét sổ...',
  resetButtonLabel: 'Làm lại',
  diffMetricLabel: 'Tổng chênh lệch phát hiện',
  filters: [
    { key: 'all', label: 'Tất cả' },
    { key: 'missing', label: 'Thiếu' },
    { key: 'wrong_owner', label: 'Nhầm người' },
    { key: 'amount_mismatch', label: 'Lệch tiền' },
  ] as const,
} as const;

export const FAQ_CONTENT = {
  eyebrow: 'CÂU HỎI THƯỜNG GẶP',
  title: 'Những điều cần biết trước khi dùng.',
  items: [
    {
      id: 'storage',
      question: 'Dữ liệu hoá đơn được lưu ở đâu? Có lưu file PDF không?',
      answer:
        'Các trường hoá đơn đã bóc tách (số hoá đơn, ký hiệu, ngày lập, người mua, số tiền) và kết quả đối chiếu được lưu trên máy chủ theo từng tài khoản, cách ly bằng Row Level Security. File PDF được đọc trên trình duyệt và không lưu lên máy chủ; file Excel kế toán cũng không lưu cả sheet.',
    },
    {
      id: 'switch-computer',
      question: 'Đổi máy tính hoặc dùng ở văn phòng và ở nhà thì sao?',
      answer:
        'Bạn chỉ cần đăng nhập cùng một tài khoản InvoCheck trên máy mới là thấy đầy đủ toàn bộ hoá đơn, cài đặt và lịch sử đối chiếu. Bạn vẫn có thể xuất file sao lưu Excel (.xlsx) bất cứ lúc nào để lưu trữ riêng.',
    },
    {
      id: 'forgot-password',
      question: 'Quên mật khẩu thì lấy lại bằng cách nào?',
      answer:
        'Bạn có thể thêm email khôi phục (không bắt buộc) trong Cài đặt và xác minh bằng mã 6 số. Khi quên mật khẩu, hãy vào trang Khôi phục mật khẩu hoặc gửi yêu cầu tại trang Hỗ trợ để được cấp lại truy cập.',
    },
    {
      id: 'free-limits',
      question: 'Gói Free giới hạn 30 hoá đơn và 2 lượt đối chiếu được tính ra sao?',
      answer:
        'Hạn mức gói Free tính trọn đời theo tài khoản (xoá hoá đơn không hoàn lượt; hoá đơn trùng bị bỏ qua và không trừ lượt). Một lượt đối chiếu tính theo tổ hợp mới gồm Kỳ + file Excel + Sheet — bạn lọc, đổi tên KD, đổi Trước/Sau VAT hoặc xem lại kết quả đã lưu đều không tốn thêm lượt.',
    },
    {
      id: 'pro-expiry',
      question: 'Khi hết hạn gói Pro thì dữ liệu của tôi có bị khoá hay mất không?',
      answer:
        'Không. Gói Pro không tự động gia hạn. Khi hết hạn, toàn bộ hoá đơn và dữ liệu của bạn vẫn giữ nguyên; bạn vẫn xem, xuất Excel và xoá bình thường. Việc thêm hoá đơn mới hoặc chạy tổ hợp đối chiếu mới sẽ áp theo hạn mức Free với bộ đếm đã dùng.',
    },
    {
      id: 'refund',
      question: 'Chính sách hoàn tiền như thế nào?',
      answer:
        '[TODO — Chủ sản phẩm điền chính sách hoàn tiền cụ thể trước khi thu tiền]. Nếu gặp sự cố chuyển khoản nhầm số tiền hoặc đã thanh toán nhưng chưa kích hoạt, vui lòng gửi ticket mục Thanh toán để được đối soát và xử lý.',
    },
  ] satisfies FaqItem[],
} as const;

export const FINAL_CTA_CONTENT = {
  eyebrow: 'CHỐT SỔ CUỐI THÁNG',
  title: 'Đóng sổ tháng này nhẹ đầu hơn.',
  buttonLabel: 'Xem thử ứng dụng',
  buttonHref: '/app',
  stampText: 'ĐÃ KHỚP',
} as const;

export const FOOTER_CONTENT = {
  brandName: 'InvoCheck',
  tagline: 'Sổ hoá đơn & đối chiếu kế toán cuối tháng.',
  links: [
    { label: 'Bảng giá', href: '/pricing' },
    { label: 'Vào ứng dụng', href: '/app' },
    { label: 'Điều khoản', href: '/terms' },
    { label: 'Chính sách dữ liệu', href: '/privacy' },
    { label: 'Bảo mật', href: '/security' },
    { label: 'Hỗ trợ', href: '/support' },
  ] satisfies NavLinkItem[],
} as const;
