import type { Metadata } from 'next';
import Link from 'next/link';
import { CURRENT_TERMS_VERSION } from '@/lib/auth/constants';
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

export default function PrivacyPage() {
  return (
    <LegalDocumentLayout
      eyebrow="PHÁP LÝ · DỮ LIỆU CÁ NHÂN"
      title="Chính sách dữ liệu"
      version={CURRENT_TERMS_VERSION}
      updatedAt="29/12/2026"
      toc={TOC}
      summaryPoints={[
        'Chỉ thu thập thông tin tối thiểu để vận hành dịch vụ (username, mật khẩu đã băm, trường hoá đơn đã bóc tách và kết quả đối chiếu). Email khôi phục là tuỳ chọn.',
        'Không lưu file PDF hoá đơn, không lưu cả sheet Excel kế toán, không bán dữ liệu và không dùng cho quảng cáo.',
        'Bạn có thể tự xuất và xoá dữ liệu ngay trong Cài đặt, hoặc gửi yêu cầu quyền dữ liệu cá nhân qua ticket hỗ trợ theo thời hạn luật định.',
      ]}
    >
      <div className="rounded-[10px] border border-amber-border bg-amber-soft/60 p-4 text-[14px] leading-relaxed text-ink">
        <strong>Lưu ý bản nháp:</strong> Chính sách này được soạn căn cứ Luật Bảo vệ dữ liệu cá
        nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP. Các mục <code>[TODO]</code> và hồ sơ đánh
        giá tác động chuyển dữ liệu ra nước ngoài cần được chủ sản phẩm và luật sư hoàn tất trước
        khi vận hành thương mại.
      </div>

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
                <td className="py-3 px-4 font-medium">Username, mật khẩu đã băm</td>
                <td className="py-3 px-4 text-muted">Đăng nhập và khôi phục quyền truy cập</td>
                <td className="py-3 px-4 text-muted">Đến khi xoá tài khoản</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Email khôi phục (nếu bạn tự nhập)</td>
                <td className="py-3 px-4 text-muted">Gửi mã 6 số để xác minh và lấy lại mật khẩu</td>
                <td className="py-3 px-4 text-muted">Đến khi bạn gỡ email hoặc xoá tài khoản</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Trường hoá đơn &amp; kết quả đối chiếu (gồm tên người mua, tên nhân viên KD)</td>
                <td className="py-3 px-4 text-muted">Cung cấp tính năng quản lý và đối chiếu</td>
                <td className="py-3 px-4 text-muted">Đến khi bạn xoá dữ liệu hoặc xoá tài khoản</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Mã thiết bị (cookie ký HMAC, visitor ID) &amp; mã băm SHA-256 hoá đơn</td>
                <td className="py-3 px-4 text-muted">Áp dụng giới hạn gói miễn phí (3 tài khoản/máy, chống tải lại hoá đơn Free)</td>
                <td className="py-3 px-4 text-muted">[TODO — thời hạn cụ thể], kể cả sau khi xoá tài khoản</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Đơn thanh toán &amp; mã tham chiếu giao dịch (không lưu tên/STK người chuyển)</td>
                <td className="py-3 px-4 text-muted">Kích hoạt gói Pro và đối soát kế toán</td>
                <td className="py-3 px-4 text-muted">[TODO — theo quy định lưu trữ chứng từ kế toán]</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Log kỹ thuật, địa chỉ IP (dạng băm giới hạn tốc độ)</td>
                <td className="py-3 px-4 text-muted">Bảo mật, chống tấn công và sửa lỗi (không ghi nội dung hoá đơn hay Excel vào log)</td>
                <td className="py-3 px-4 text-muted">[TODO — ví dụ 30–90 ngày]</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="ben-xu-ly" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          2. Bên xử lý dữ liệu &amp; nơi lưu trữ
        </h2>
        <p>
          Để vận hành dịch vụ ổn định, InvoCheck sử dụng hạ tầng của các nhà cung cấp sau. Một số
          dữ liệu có thể được lưu trữ và xử lý tại máy chủ đặt ở nước ngoài (cụ thể theo khu vực
          máy chủ bạn chọn):
        </p>
        <ul className="list-disc pl-6 space-y-1.5 text-muted">
          <li><strong className="text-ink">Supabase</strong> (Cơ sở dữ liệu PostgreSQL &amp; xác thực): [TODO — ghi rõ vùng đặt máy chủ, ví dụ Singapore].</li>
          <li><strong className="text-ink">Vercel</strong> (Lưu trữ và chạy ứng dụng web): [TODO — vùng máy chủ / mạng biên toàn cầu].</li>
          <li><strong className="text-ink">payOS</strong> (Cổng thanh toán QR chuyển khoản): máy chủ đặt tại Việt Nam.</li>
          <li><strong className="text-ink">Cloudflare</strong> (Turnstile chống bot): mạng biên toàn cầu.</li>
          <li><strong className="text-ink">Google (Gmail SMTP)</strong> (Chỉ khi gửi mã xác minh 6 số tới email khôi phục): hạ tầng toàn cầu của Google.</li>
        </ul>
      </section>

      <section id="cam-ket" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          3. Cam kết sử dụng dữ liệu
        </h2>
        <p>
          InvoCheck <strong>không bán dữ liệu cá nhân</strong>, không chia sẻ danh sách khách hàng
          hoặc hoá đơn của bạn cho bên thứ ba phục vụ mục đích tiếp thị hay quảng cáo, và không
          ghi nội dung hoá đơn hay file Excel vào nhật ký hệ thống (log).
        </p>
      </section>

      <section id="quyen-nguoi-dung" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          4. Quyền của bạn &amp; thời hạn xử lý
        </h2>
        <p>
          Bạn có quyền xem, chỉnh sửa, xuất bản sao, xoá dữ liệu, rút lại sự đồng ý, hạn chế hoặc
          phản đối xử lý dữ liệu và khiếu nại. Nút <strong>Xuất sao lưu (.xlsx)</strong> và{' '}
          <strong>Xoá dữ liệu / Xoá tài khoản</strong> trong mục Cài đặt hoạt động ngay lập tức.
        </p>
        <p>
          Với các yêu cầu cần xử lý thủ công, vui lòng gửi tại{' '}
          <Link href="/support?category=privacy" className="font-semibold text-ledger underline">
            Trung tâm hỗ trợ (loại Dữ liệu cá nhân)
          </Link>
          . Thời hạn xử lý áp dụng:
        </p>

        <div className="overflow-x-auto rounded-[12px] border border-line bg-surface">
          <table className="w-full text-left border-collapse text-[14px]">
            <thead>
              <tr className="bg-paper border-b border-line">
                <th className="py-3 px-4 font-semibold">Loại yêu cầu</th>
                <th className="py-3 px-4 font-semibold">Báo đã tiếp nhận</th>
                <th className="py-3 px-4 font-semibold">Hoàn thành tối đa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <td className="py-3 px-4">Xem, sửa, cung cấp bản sao dữ liệu</td>
                <td className="py-3 px-4 font-mono">2 ngày làm việc</td>
                <td className="py-3 px-4 font-mono">10 ngày</td>
              </tr>
              <tr>
                <td className="py-3 px-4">Rút đồng ý, hạn chế, phản đối xử lý</td>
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
          5. Xoá tài khoản &amp; dữ liệu giữ lại để chống lách hạn mức
        </h2>
        <p>
          Khi bạn xoá tài khoản, toàn bộ hồ sơ tài khoản, email khôi phục, danh sách hoá đơn và
          lịch sử đối chiếu sẽ bị xoá vĩnh viễn khỏi cơ sở dữ liệu nghiệp vụ.
        </p>
        <p>
          Để đảm bảo tính công bằng của gói miễn phí, hệ thống chỉ giữ lại <strong>suất thiết
          bị</strong> và <strong>mã băm một chiều SHA-256</strong> của hoá đơn đã dùng (không kèm
          tên người mua, số tiền hay bất kỳ nội dung đọc được nào của hoá đơn).
        </p>
      </section>
    </LegalDocumentLayout>
  );
}
