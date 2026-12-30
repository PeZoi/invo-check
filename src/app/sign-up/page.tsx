import type { Metadata } from 'next';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import { SignUpForm } from '@/components/auth/SignUpForm';
import { sanitizeNextPath } from '@/lib/auth/constants';
import { getPublicRuntimeConfig } from '@/lib/config/public-config';
import { formatLimitLabel } from '@/lib/config/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const config = await getPublicRuntimeConfig();
  const invText = formatLimitLabel(config.plans.free.invoiceLimit, 'hoá đơn');
  const recText = formatLimitLabel(config.plans.free.reconcileLimit, 'lượt đối chiếu');
  return {
    title: 'Đăng ký miễn phí — InvoCheck',
    description: `Tạo tài khoản InvoCheck miễn phí với ${invText} và ${recText} trọn đời. Không cần thẻ, email không bắt buộc.`,
  };
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [params, config] = await Promise.all([
    searchParams,
    getPublicRuntimeConfig(),
  ]);
  const nextPath = sanitizeNextPath(params.next, '/app');
  const invText = formatLimitLabel(config.plans.free.invoiceLimit, 'hoá đơn');
  const recText = formatLimitLabel(config.plans.free.reconcileLimit, 'lượt đối chiếu');
  const eyebrow = `${invText} · ${recText} miễn phí`.toUpperCase();

  return (
    <AuthSplitShell
      eyebrow={eyebrow}
      headline="Một tài khoản nhẹ nhàng, không hỏi thừa."
      description="Chỉ cần username và mật khẩu. Bạn có thể thêm email khôi phục bất cứ lúc nào trong Cài đặt."
    >
      <SignUpForm
        nextPath={nextPath}
        freeSummary={`${invText} và ${recText} miễn phí`}
        allowSignups={config.settings.allowSignups}
      />
    </AuthSplitShell>
  );
}
