import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getPublicRuntimeConfig,
  getPublishedCmsDocument,
} from '@/lib/config/public-config';
import { LegalDocumentLayout } from '@/components/legal/LegalDocumentLayout';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng — InvoCheck',
  description: 'Điều khoản sử dụng dịch vụ quản lý hoá đơn PDF và đối chiếu Excel kế toán InvoCheck.',
};

const TOC = [
  { id: 'dich-vu', label: 'Dịch vụ & Đơn vị vận hành' },
  { id: 'ho-tro', label: 'Kết quả chỉ mang tính hỗ trợ' },
  { id: 'tai-khoan', label: 'Tài khoản & Thiết bị miễn phí' },
  { id: 'du-lieu-tai-len', label: 'Quyền đối với dữ liệu tải lên' },
  { id: 'goi-thanh-toan', label: 'Gói dịch vụ, thanh toán & hoàn tiền' },
  { id: 'hanh-vi-cam', label: 'Hành vi bị cấm' },
  { id: 'tam-khoa-cham-dut', label: 'Ngừng dịch vụ, tạm khoá & khiếu nại' },
  { id: 'luat-ap-dung', label: 'Trách nhiệm, thay đổi điều khoản & luật áp dụng' },
];

export default async function TermsPage() {
  const [config, publishedDoc] = await Promise.all([
    getPublicRuntimeConfig(),
    getPublishedCmsDocument('terms'),
  ]);
  const maxPerDevice = config.settings.maxFreeAccountsPerDevice;
  const termsVersion = publishedDoc?.version || config.settings.currentTermsVersion;

  if (publishedDoc?.content?.body?.trim()) {
    return (
      <LegalDocumentLayout
        eyebrow="PHÁP LÝ · ĐIỀU KHOẢN"
        title={publishedDoc.title || 'Điều khoản sử dụng'}
        version={termsVersion}
        updatedAt={(publishedDoc.publishedAt || publishedDoc.updatedAt).slice(0, 10)}
        toc={[]}
        summaryPoints={[
          `Phiên bản công bố: ${termsVersion}.`,
          `Giới hạn gói miễn phí hiện hành: tối đa ${maxPerDevice} tài khoản mỗi thiết bị.`,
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
      eyebrow="PHÁP LÝ · ĐIỀU KHOẢN"
      title="Điều khoản sử dụng"
      version={termsVersion}
      updatedAt="29/12/2026"
      toc={TOC}
      summaryPoints={[
        'InvoCheck hỗ trợ đọc hoá đơn PDF và đối chiếu với file Excel kế toán; bạn vẫn phải kiểm tra lại kết quả trước khi dùng cho mục đích kế toán hoặc thuế.',
        'Gói Pro thanh toán theo kỳ (tháng hoặc năm), không tự động gia hạn. Bạn có thể ngừng dùng dịch vụ bất cứ lúc nào.',
        `Mỗi thiết bị được cấp tối đa ${maxPerDevice} tài khoản có hạn mức miễn phí; nghiêm cấm tạo nhiều tài khoản để lách giới hạn.`,
      ]}
    >
      <section id="dich-vu" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          1. Dịch vụ &amp; Đơn vị vận hành
        </h2>
        <p>
          InvoCheck là ứng dụng web giúp người dùng quản lý thông tin hoá đơn từ file PDF và đối
          chiếu với bảng kê Excel của bộ phận kế toán.
        </p>
        <ul className="list-disc pl-6 space-y-1 text-muted">
          <li>Đơn vị vận hành: <strong className="text-ink">Đang cập nhật</strong></li>
          <li>Địa chỉ trụ sở: <strong className="text-ink">Đang cập nhật</strong></li>
          <li>Mã số thuế / Giấy chứng nhận đăng ký: <strong className="text-ink">Đang cập nhật</strong></li>
          <li>
            Kênh liên hệ &amp; tiếp nhận yêu cầu:{' '}
            <Link href="/support" className="font-semibold text-ledger underline">
              Trung tâm hỗ trợ (/support)
            </Link>
          </li>
        </ul>
      </section>

      <section id="ho-tro" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          2. Kết quả chỉ mang tính hỗ trợ
        </h2>
        <p>
          Khi đọc thông tin từ file PDF hoá đơn và so sánh với file Excel, đôi lúc vẫn có thể xảy
          ra nhầm lẫn do mẫu hoá đơn khác nhau, file bị scan mờ hoặc bảng Excel đổi vị trí cột. Vì
          vậy, kết quả trên InvoCheck giúp bạn rà soát nhanh hơn nhưng bạn vẫn cần kiểm tra lại
          trước khi chốt doanh số, làm báo cáo kế toán hoặc kê khai thuế.
        </p>
      </section>

      <section id="tai-khoan" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          3. Tài khoản &amp; Giới hạn thiết bị miễn phí
        </h2>
        <p>
          Bạn tự chịu trách nhiệm bảo mật mật khẩu và email khôi phục (nếu có) của tài khoản.
        </p>
        <p>
          Để duy trì hạn mức dùng thử công bằng, mỗi thiết bị được cấp tối đa{' '}
          <strong>{maxPerDevice} tài khoản có lượt miễn phí</strong>. Tài khoản vượt quá giới hạn
          này trên cùng thiết bị vẫn có thể đăng ký và nâng cấp gói Pro bình thường. Việc xoá tài
          khoản không hoàn lại suất miễn phí trên thiết bị.
        </p>
      </section>

      <section id="du-lieu-tai-len" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          4. Quyền đối với dữ liệu tải lên
        </h2>
        <p>
          Bạn cam kết có đầy đủ quyền hợp pháp để tải lên, bóc tách và đối chiếu các hoá đơn và
          file Excel đưa vào InvoCheck, đồng thời tự chịu trách nhiệm về tính chính xác và tính
          hợp pháp của dữ liệu đó.
        </p>
      </section>

      <section id="goi-thanh-toan" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          5. Gói dịch vụ, thanh toán &amp; hoàn tiền
        </h2>
        <p>
          Hạn mức gói Free và mức giá gói Pro được công bố công khai tại trang{' '}
          <Link href="/pricing" className="font-semibold text-ledger underline">
            Bảng giá (/pricing)
          </Link>
          . Thanh toán thực hiện qua chuyển khoản QR (payOS) theo từng kỳ 1 tháng hoặc 1 năm,{' '}
          <strong>không tự động gia hạn</strong>. Khi hết hạn Pro, dữ liệu của bạn được giữ nguyên
          và bạn vẫn xem, xuất Excel hoặc xoá bình thường.
        </p>
        <p>
          <strong>Chính sách hoàn tiền:</strong> Đang cập nhật. Nếu gặp sự cố thanh toán như
          chuyển nhầm số tiền hoặc đã chuyển khoản nhưng gói chưa được kích hoạt, bạn hãy gửi yêu
          cầu tại{' '}
          <Link href="/support?category=payment" className="font-semibold text-ledger underline">
            mục Hỗ trợ thanh toán
          </Link>{' '}
          để chúng tôi kiểm tra và xử lý ngay.
        </p>
      </section>

      <section id="hanh-vi-cam" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          6. Hành vi bị cấm
        </h2>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>Tải lên hoặc xử lý dữ liệu trái phép, vi phạm quyền riêng tư hoặc bí mật kinh doanh của bên thứ ba.</li>
          <li>Dò mật khẩu, khai thác lỗ hổng, tấn công gây quá tải hoặc phá hoại hệ thống.</li>
          <li>Tạo hàng loạt tài khoản, chia sẻ hoá đơn giữa nhiều tài khoản Free hoặc dùng công cụ tự động nhằm lách giới hạn miễn phí.</li>
        </ul>
      </section>

      <section id="tam-khoa-cham-dut" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          7. Ngừng dịch vụ, tạm khoá &amp; quy trình khiếu nại
        </h2>
        <p>
          Bạn có quyền ngừng sử dụng dịch vụ, xuất dữ liệu hoặc xoá tài khoản bất cứ lúc nào trong
          mục Cài đặt. Trường hợp InvoCheck buộc phải tạm khoá hoặc chấm dứt tài khoản do vi phạm
          điều khoản, chúng tôi sẽ thông báo lý do rõ ràng và tạo điều kiện cho bạn xuất dữ liệu
          trừ khi pháp luật nghiêm cấm.
        </p>
        <p>
          <strong>Quy trình khiếu nại:</strong> Gửi khiếu nại tại{' '}
          <Link href="/support?category=complaint" className="font-semibold text-ledger underline">
            Trung tâm hỗ trợ (mục Khiếu nại)
          </Link>
          . Chúng tôi xác nhận đã tiếp nhận trong tối đa <strong>3 ngày làm việc</strong> và thông
          báo phương án xử lý cụ thể (thời hạn hoàn thành chi tiết: đang cập nhật).
        </p>
      </section>

      <section id="luat-ap-dung" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-[22px] font-semibold text-ink">
          8. Giới hạn trách nhiệm, thay đổi điều khoản &amp; luật áp dụng
        </h2>
        <p>
          Điều khoản giới hạn trách nhiệm bồi thường chi tiết: Đang cập nhật. Khi Điều khoản sử
          dụng có thay đổi phiên bản, hệ thống sẽ thông báo để bạn xem và xác nhận đồng ý lại; nếu
          từ chối, bạn vẫn có quyền xuất toàn bộ dữ liệu và xoá tài khoản.
        </p>
        <p>
          Điều khoản này được điều chỉnh và giải thích theo <strong>pháp luật nước Cộng hoà xã hội
          chủ nghĩa Việt Nam</strong>.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}
