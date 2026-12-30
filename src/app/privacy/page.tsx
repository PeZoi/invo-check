import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getPublicRuntimeConfig,
  getPublishedCmsDocument,
} from '@/lib/config/public-config';
import { LegalDocumentLayout } from '@/components/legal/LegalDocumentLayout';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Chính sách dữ liệu cá nhân — InvoCheck',
  description: 'Minh bạch dữ liệu InvoCheck thu thập, mục đích, nơi lưu trữ, bên xử lý, thời gian giữ và quyền của người dùng.',
};

const TOC = [
  { id: 'thu-thap', label: 'Dữ liệu thu thập, mục đích & thời gian giữ' },
  { id: 'ben-xu-ly', label: 'Bên xử lý dữ liệu & chuyển dữ liệu ra nước ngoài' },
  { id: 'cam-ket', label: 'Cam kết sử dụng dữ liệu' },
  { id: 'quyen-nguoi-dung', label: 'Quyền của bạn & thời hạn xử lý' },
  { id: 'xoa-tai-khoan', label: 'Xoá tài khoản & dữ liệu chống lách hạn mức' },
];

export default async function PrivacyPage() {
  const [config, publishedDoc] = await Promise.all([
    getPublicRuntimeConfig(),
    getPublishedCmsDocument('privacy'),
  ]);
  const maxPerDevice = config.settings.maxFreeAccountsPerDevice;
  const termsVersion = publishedDoc?.version || config.settings.currentTermsVersion;

  if (publishedDoc?.content?.body?.trim()) {
    return (
      <LegalDocumentLayout
        eyebrow="PHÁP LÝ · DỮ LIỆU CÁ NHÂN"
        title={publishedDoc.title || 'Chính sách dữ liệu'}
        version={termsVersion}
        updatedAt={(publishedDoc.publishedAt || publishedDoc.updatedAt).slice(0, 10)}
        toc={[]}
        summaryPoints={[
          `Phiên bản công bố: ${termsVersion}.`,
          `Giới hạn thiết bị miễn phí hiện hành: tối đa ${maxPerDevice} tài khoản/máy.`,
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
      eyebrow="PHÁP LÝ · DỮ LIỆU CÁ NHÂN"
      title="Chính sách dữ liệu"
      version={termsVersion}
      updatedAt="29/12/2026"
      toc={TOC}
      summaryPoints={[
        'Chỉ lưu những thông tin tối thiểu để ứng dụng chạy được (tên đăng nhập, mật khẩu đã mã hoá, thông tin chính của hoá đơn và kết quả đối chiếu). Email khôi phục là tuỳ chọn.',
        'Không lưu file PDF hoá đơn, không lưu cả file Excel của kế toán, không bán dữ liệu và không dùng để quảng cáo.',
        'Bạn có thể tự tải file sao lưu hoặc xoá dữ liệu ngay trong Cài đặt bất cứ lúc nào.',
      ]}
    >
      <section id="thu-thap" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          1. Dữ liệu thu thập, mục đích &amp; thời gian giữ
        </h2>
        <div className="overflow-x-auto rounded-[12px] border border-line bg-surface">
          <table className="w-full text-left border-collapse text-[14px] min-w-[540px]">
            <thead>
              <tr className="bg-paper border-b border-line">
                <th className="py-3 px-4 font-semibold">Loại dữ liệu</th>
                <th className="py-3 px-4 font-semibold">Mục đích</th>
                <th className="py-3 px-4 font-semibold">Thời gian giữ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <td className="py-3 px-4 font-medium">Tên đăng nhập &amp; mật khẩu (đã mã hoá)</td>
                <td className="py-3 px-4 text-muted">Giúp bạn đăng nhập và bảo vệ tài khoản</td>
                <td className="py-3 px-4 text-muted">Đến khi bạn xoá tài khoản</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Email khôi phục (nếu bạn tự thêm)</td>
                <td className="py-3 px-4 text-muted">Gửi mã 6 số khi bạn cần xác minh hoặc lấy lại mật khẩu</td>
                <td className="py-3 px-4 text-muted">Đến khi bạn gỡ email hoặc xoá tài khoản</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Thông tin hoá đơn &amp; kết quả đối chiếu (gồm tên người mua, tên nhân viên kinh doanh)</td>
                <td className="py-3 px-4 text-muted">Hiển thị danh sách hoá đơn và đối chiếu với file Excel của bạn</td>
                <td className="py-3 px-4 text-muted">Đến khi bạn xoá dữ liệu hoặc xoá tài khoản</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Mã nhận diện thiết bị &amp; dấu nhận diện hoá đơn đã mã hoá</td>
                <td className="py-3 px-4 text-muted">
                  Áp dụng giới hạn dùng thử ({maxPerDevice} tài khoản miễn phí/máy và tránh dùng lại hoá đơn miễn phí ở nhiều tài khoản)
                </td>
                <td className="py-3 px-4 text-muted">Đang cập nhật (giữ lại cả sau khi xoá tài khoản)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Thông tin đơn hàng &amp; mã giao dịch (không lưu tên hay số tài khoản ngân hàng của bạn)</td>
                <td className="py-3 px-4 text-muted">Kích hoạt gói Pro và đối soát thanh toán</td>
                <td className="py-3 px-4 text-muted">Đang cập nhật (theo quy định lưu trữ chứng từ kế toán)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Nhật ký chống spam và sửa lỗi hệ thống</td>
                <td className="py-3 px-4 text-muted">Giữ hệ thống ổn định, chống đăng nhập tự động (không ghi nội dung hoá đơn hay file Excel)</td>
                <td className="py-3 px-4 text-muted">Đang cập nhật</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="ben-xu-ly" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          2. Đơn vị cung cấp hạ tầng &amp; nơi lưu trữ
        </h2>
        <p>
          Để ứng dụng chạy ổn định và nhanh, InvoCheck sử dụng dịch vụ hạ tầng của các đối tác
          dưới đây. Một phần dữ liệu có thể được lưu trên máy chủ đặt ở nước ngoài:
        </p>
        <ul className="list-disc pl-6 space-y-1.5 text-muted">
          <li><strong className="text-ink">Supabase</strong> (lưu dữ liệu tài khoản và hoá đơn): Đang cập nhật.</li>
          <li><strong className="text-ink">Vercel</strong> (máy chủ chạy trang web): Đang cập nhật.</li>
          <li><strong className="text-ink">payOS</strong> (cổng thanh toán chuyển khoản QR): máy chủ đặt tại Việt Nam.</li>
          <li><strong className="text-ink">Cloudflare</strong> (kiểm tra chống đăng ký tự động): hệ thống máy chủ toàn cầu.</li>
          <li><strong className="text-ink">Google Gmail</strong> (chỉ dùng khi gửi mã xác minh 6 số tới email khôi phục của bạn): hạ tầng toàn cầu của Google.</li>
        </ul>
      </section>

      <section id="cam-ket" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          3. Cam kết sử dụng dữ liệu
        </h2>
        <p>
          InvoCheck <strong>không bán thông tin cá nhân</strong>, không chia sẻ danh sách khách
          hàng hay hoá đơn của bạn cho bên thứ ba để quảng cáo, và không ghi nội dung hoá đơn hay
          file Excel vào nhật ký lỗi của hệ thống.
        </p>
      </section>

      <section id="quyen-nguoi-dung" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          4. Quyền của bạn &amp; thời hạn xử lý
        </h2>
        <p>
          Bạn luôn có quyền xem, sửa, tải bản sao, yêu cầu ngừng xử lý hoặc xoá dữ liệu của mình.
          Hai nút <strong>Xuất sao lưu (.xlsx)</strong> và{' '}
          <strong>Xoá dữ liệu / Xoá tài khoản</strong> trong mục Cài đặt có hiệu lực ngay lập tức.
        </p>
        <p>
          Nếu cần hỗ trợ thêm, bạn hãy gửi yêu cầu tại{' '}
          <Link href="/support?category=privacy" className="font-semibold text-ledger underline">
            Trung tâm hỗ trợ (mục Dữ liệu cá nhân)
          </Link>
          . Thời gian phản hồi và xử lý:
        </p>

        <div className="overflow-x-auto rounded-[12px] border border-line bg-surface">
          <table className="w-full text-left border-collapse text-[14px]">
            <thead>
              <tr className="bg-paper border-b border-line">
                <th className="py-3 px-4 font-semibold">Loại yêu cầu</th>
                <th className="py-3 px-4 font-semibold">Xác nhận tiếp nhận</th>
                <th className="py-3 px-4 font-semibold">Hoàn thành tối đa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <td className="py-3 px-4">Xem, sửa hoặc nhận bản sao dữ liệu</td>
                <td className="py-3 px-4 font-mono">2 ngày làm việc</td>
                <td className="py-3 px-4 font-mono">10 ngày</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Rút đồng ý, hạn chế hoặc ngừng xử lý dữ liệu</td>
                <td className="py-3 px-4 font-mono">2 ngày làm việc</td>
                <td className="py-3 px-4 font-mono">15 ngày</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Xoá dữ liệu cá nhân</td>
                <td className="py-3 px-4 font-mono">2 ngày làm việc</td>
                <td className="py-3 px-4 font-mono">20 ngày</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="xoa-tai-khoan" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          5. Khi bạn xoá tài khoản
        </h2>
        <p>
          Khi bạn bấm xoá tài khoản, toàn bộ thông tin tài khoản, email khôi phục, danh sách hoá
          đơn và lịch sử đối chiếu của bạn sẽ bị xoá vĩnh viễn khỏi hệ thống.
        </p>
        <p>
          Để đảm bảo gói dùng thử công bằng cho mọi người, hệ thống chỉ giữ lại{' '}
          <strong>lượt dùng thử đã cấp trên thiết bị</strong> và{' '}
          <strong>dấu nhận diện đã mã hoá</strong> của các hoá đơn miễn phí đã dùng (dấu này không
          chứa tên người mua, số tiền hay bất kỳ nội dung nào có thể đọc lại được).
        </p>
      </section>
    </LegalDocumentLayout>
  );
}
