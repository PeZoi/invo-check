import type { Metadata } from 'next';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import { SignInForm } from '@/components/auth/SignInForm';
import { sanitizeNextPath } from '@/lib/auth/constants';

export const metadata: Metadata = {
  title: 'Đăng nhập — InvoCheck',
  description: 'Đăng nhập bằng username và mật khẩu để truy cập sổ hoá đơn và lịch sử đối chiếu trên mọi thiết bị.',
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, '/app');

  return (
    <AuthSplitShell
      eyebrow="SOÁT SỔ CUỐI THÁNG"
      headline="Mở sổ ở đâu, dữ liệu khớp ở đó."
      description="Đăng nhập để xem lại toàn bộ hoá đơn PDF đã bóc tách và lịch sử đối chiếu Excel trên mọi máy tính."
    >
      <SignInForm nextPath={nextPath} />
    </AuthSplitShell>
  );
}
