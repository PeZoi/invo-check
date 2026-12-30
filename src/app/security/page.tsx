import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import {
  getPublicRuntimeConfig,
  getPublishedCmsDocument,
} from '@/lib/config/public-config';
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

export default async function SecurityPage() {
  const [config, publishedDoc] = await Promise.all([
    getPublicRuntimeConfig(),
    getPublishedCmsDocument('security'),
  ]);

  if (publishedDoc?.content?.body?.trim()) {
    return (
      <LegalDocumentLayout
        eyebrow="PHÁP LÝ · BẢO MẬT"
        title={publishedDoc.title || 'Bảo mật hệ thống'}
        version={publishedDoc.version || config.settings.currentTermsVersion}
        updatedAt={(publishedDoc.publishedAt || publishedDoc.updatedAt).slice(0, 10)}
        toc={[]}
        summaryPoints={[
          `Phiên bản công bố: ${publishedDoc.version || config.settings.currentTermsVersion}.`,
        ]}
      >
        <div className="whitespace-pre-wrap text-[15px] leading-[1.75] text-ink">
          {publishedDoc.content.body}
        </div>
      </LegalDocumentLayout>
    );
  }

  return (
    <LegalDocumentLayout
      eyebrow="PHÁP LÝ · BẢO MẬT"
      title="Bảo mật hệ thống"
      version={config.settings.currentTermsVersion}
      updatedAt="29/12/2026"
      toc={TOC}
      summaryPoints={[
        'Chỉ giới thiệu đúng những biện pháp bảo vệ đang hoạt động thực tế trên hệ thống.',
        'Kết nối được mã hoá HTTPS, dữ liệu tách riêng cho từng tài khoản và không ai xem lại được mật khẩu của bạn.',
        'Không lưu file PDF hoá đơn và không lưu toàn bộ bảng Excel của kế toán lên máy chủ.',
      ]}
    >
      <section id="bien-phap" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          1. Bốn lớp bảo vệ đang áp dụng
        </h2>
        <SecurityCardsClient />
      </section>

      <section id="pham-vi-trung-thuc" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          2. Chia sẻ thẳng thắn về bảo mật
        </h2>
        <p>
          Không có hệ thống trực tuyến nào an toàn tuyệt đối 100%. Vì vậy InvoCheck chọn cách thu
          thập ít dữ liệu nhất có thể: dữ liệu của mỗi tài khoản được tách biệt riêng, người quản
          trị không xem được nội dung hoá đơn hay kết quả đối chiếu, và hệ thống không ghi thông
          tin hoá đơn hay file Excel vào nhật ký sửa lỗi.
        </p>
        <p>
          Để tài khoản an toàn hơn, bạn nên đặt mật khẩu riêng từ 8 ký tự trở lên, thêm email
          khôi phục trong mục Cài đặt và tải file Excel sao lưu định kỳ về máy.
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
                Phát hiện lỗi bảo mật hoặc điểm bất thường?
              </p>
              <p className="text-[14px] text-ink/85 leading-relaxed">
                Xin đừng đăng công khai chi tiết lỗi trước khi chúng tôi kịp xử lý. Hãy gửi báo
                cáo trực tiếp tại mục <strong>Bảo mật</strong> (chúng tôi ưu tiên phản hồi trong
                tối đa 2 ngày) — và không đính kèm mật khẩu hay dữ liệu của người dùng khác.
              </p>
            </div>
          </div>
          <div>
            <Link
              href="/support?category=security&subject=B%C3%A1o%20l%E1%BB%97i%20b%E1%BA%A3o%20m%E1%BA%ADt"
              className="inline-flex h-11 items-center justify-center rounded-[8px] bg-stamp-solid hover:bg-stamp-hover px-5 text-[14px] font-semibold text-[#FFFDF8] transition-colors"
            >
              Gửi báo lỗi bảo mật
            </Link>
          </div>
        </div>
      </section>
    </LegalDocumentLayout>
  );
}
