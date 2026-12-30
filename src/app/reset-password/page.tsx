import type { Metadata } from 'next';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

export const metadata: Metadata = {
  title: 'Khôi phục mật khẩu — InvoCheck',
  description: 'Khôi phục mật khẩu tài khoản InvoCheck qua email khôi phục hoặc gửi yêu cầu hỗ trợ.',
};

export default function ResetPasswordPage() {
  return (
    <AuthSplitShell
      eyebrow="KHÔI PHỤC TRUY CẬP"
      headline="Lấy lại mật khẩu trong vài bước."
      description="Nhập username để nhận mã qua email khôi phục đã xác minh hoặc gửi yêu cầu hỗ trợ."
    >
      <ResetPasswordForm />
    </AuthSplitShell>
  );
}
