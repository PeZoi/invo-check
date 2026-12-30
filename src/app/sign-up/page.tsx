import type { Metadata } from 'next';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import { SignUpForm } from '@/components/auth/SignUpForm';
import { sanitizeNextPath } from '@/lib/auth/constants';

export const metadata: Metadata = {
  title: 'Đăng ký miễn phí — InvoCheck',
  description: 'Tạo tài khoản InvoCheck miễn phí với 30 hoá đơn và 2 lượt đối chiếu trọn đời. Không cần thẻ, email không bắt buộc.',
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, '/app');

  return (
    <AuthSplitShell
      eyebrow="30 HOÁ ĐƠN · 2 LƯỢT ĐỐI CHIẾU MIỄN PHÍ"
      headline="Một tài khoản nhẹ nhàng, không hỏi thừa."
      description="Chỉ cần username và mật khẩu. Bạn có thể thêm email khôi phục bất cứ lúc nào trong Cài đặt."
    >
      <SignUpForm nextPath={nextPath} />
    </AuthSplitShell>
  );
}
