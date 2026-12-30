import type { Metadata } from 'next';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { LandingMotionProvider } from '@/components/landing/LandingMotionProvider';
import { Navbar } from '@/components/landing/Navbar';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { PricingContent } from '@/components/pricing/PricingContent';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bảng giá — InvoCheck',
  description:
    'Trả tiền khi bạn thấy nó đáng. Gói Free 30 hoá đơn & 2 lượt đối chiếu trọn đời; gói Pro 79.000đ/tháng hoặc 790.000đ/năm không giới hạn.',
};

export default async function PricingPage() {
  let isAuthenticated = false;
  try {
    const claims = await getServerAuthClaims();
    isAuthenticated = Boolean(claims?.userId);
  } catch {
    isAuthenticated = false;
  }

  return (
    <LandingMotionProvider>
      <div className="landing-root relative min-h-screen bg-paper text-ink selection:bg-ledger-soft selection:text-ink">
        <Navbar isAuthenticated={isAuthenticated} />
        <main id="noi-dung-chinh">
          <PricingContent isAuthenticated={isAuthenticated} />
        </main>
        <LandingFooter />
      </div>
    </LandingMotionProvider>
  );
}
