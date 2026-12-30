import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { CURRENT_TERMS_VERSION } from '@/lib/auth/constants';
import { LegalDocumentLayout } from '@/components/legal/LegalDocumentLayout';
import { SecurityCardsClient } from '@/components/legal/SecurityCardsClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bảo mật — InvoCheck',
  description: 'Các biện pháp bảo mật thực tế đã được triển khai và kiểm thử trên InvoCheck.',
};

const TOC = [
  { id: 'bien-phap', label: 'Bốn lớp bảo vệ đã kiểm thử' },
  { id: 'pham-vi-trung-thuc', label: 'Minh bạch phạm vi bảo mật' },
  { id: 'bao-loi', label: 'Báo lỗi bảo mật' },
];

export default function SecurityPage() {
  return (
    <LegalDocumentLayout
      eyebrow="PHÁP LÝ · BẢO MẬT"
      title="Bảo mật hệ thống"
      version={CURRENT_TERMS_VERSION}
      updatedAt="29/12/2026"
      toc={TOC}
      summaryPoints={[
        'Chỉ công bố đúng các biện pháp đã được triển khai và kiểm thử thực tế trong hệ thống.',
        'Mọi kết nối dùng HTTPS, dữ liệu tách biệt theo tài khoản bằng Row Level Security, mật khẩu băm một chiều.',
        'Không lưu file PDF hoá đơn và không lưu toàn bộ sheet Excel của kế toán trên máy chủ.',
      ]}
    >
      <section id="bien-phap" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          1. Bốn lớp bảo vệ đã triển khai và kiểm thử
        </h2>
        <SecurityCardsClient />
      </section>

      <section id="pham-vi-trung-thuc" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          2. Minh bạch phạm vi bảo mật
        </h2>
        <p>
          Không có hệ thống trực tuyến nào đạt mức miễn nhiễm rủi ro hoàn toàn. InvoCheck áp dụng
          nguyên tắc thu thập tối thiểu, kiểm tra quyền ở máy chủ bằng <code>getClaims()</code>,
          cách ly dữ liệu bằng PostgreSQL Row Level Security và không ghi nội dung hoá đơn hay
          bảng Excel vào log kỹ thuật.
        </p>
        <p>
          Bạn có thể chủ động bảo vệ tài khoản của mình bằng cách đặt mật khẩu mạnh riêng biệt
          (từ 8 ký tự trở lên), thêm email khôi phục trong Cài đặt, và xuất bản sao lưu Excel định
          kỳ trong mục Cài đặt.
        </p>
      </section>

      <section id="bao-loi" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          3. Báo lỗi bảo mật
        </h2>
        <div className="rounded-[12px] border border-stamp-border bg-stamp-soft/50 p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-stamp shrink-0 mt-0.5" strokeWidth={2} />
            <div className="space-y-1.5">
              <p className="font-semibold text-ink">
                Phát hiện lỗ hổng hoặc nghi ngờ rủi ro bảo mật?
              </p>
              <p className="text-[14px] text-ink/85 leading-relaxed">
                Xin đừng công khai chi tiết lỗ hổng trước khi chúng tôi kịp khắc phục. Hãy gửi
                báo cáo trực tiếp qua ticket loại <strong>Bảo mật</strong> (ưu tiên phản hồi trong
                tối đa 2 ngày) — không kèm mật khẩu hoặc dữ liệu nhạy cảm của người dùng khác.
              </p>
            </div>
          </div>
          <div>
            <Link
              href="/support?category=security&subject=B%C3%A1o%20l%E1%BB%97i%20b%E1%BA%A3o%20m%E1%BA%ADt"
              className="inline-flex h-11 items-center justify-center rounded-[8px] bg-stamp-solid hover:bg-stamp-hover px-5 text-[14px] font-semibold text-[#FFFDF8] transition-colors"
            >
              Mở ticket báo lỗi bảo mật
            </Link>
          </div>
        </div>
      </section>
    </LegalDocumentLayout>
  );
}
