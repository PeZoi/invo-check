import type { Metadata } from 'next';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { getPublicRuntimeConfig } from '@/lib/config/public-config';
import { formatLimitLabel } from '@/lib/config/types';
import { formatNumber } from '@/lib/utils/format';
import { LandingMotionProvider } from '@/components/landing/LandingMotionProvider';
import { Navbar } from '@/components/landing/Navbar';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { PricingContent } from '@/components/pricing/PricingContent';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const config = await getPublicRuntimeConfig();
  const invText = formatLimitLabel(config.plans.free.invoiceLimit, 'hoá đơn');
  const recText = formatLimitLabel(config.plans.free.reconcileLimit, 'lượt đối chiếu');
  return {
    title: 'Bảng giá — InvoCheck',
    description: `Trả tiền khi bạn thấy nó đáng. Gói Free ${invText} & ${recText} trọn đời; gói Pro ${formatNumber(config.prices.month)}đ/tháng hoặc ${formatNumber(config.prices.year)}đ/năm.`,
  };
}

export default async function PricingPage() {
  const [runtimeConfig, isAuthenticated] = await Promise.all([
    getPublicRuntimeConfig(),
    getServerAuthClaims()
      .then((c) => Boolean(c?.userId))
      .catch(() => false),
  ]);

  return (
    <LandingMotionProvider>
      <div className="landing-root relative min-h-screen bg-paper text-ink selection:bg-ledger-soft selection:text-ink">
        <Navbar
          isAuthenticated={isAuthenticated}
          announcement={runtimeConfig.settings.topAnnouncement}
        />
        <main id="noi-dung-chinh">
          <PricingContent
            isAuthenticated={isAuthenticated}
            runtimeConfig={runtimeConfig}
          />
        </main>
        <LandingFooter />
      </div>
    </LandingMotionProvider>
  );
}
