import type { Metadata } from 'next';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { LandingMotionProvider } from '@/components/landing/LandingMotionProvider';
import { Navbar } from '@/components/landing/Navbar';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { PublicSupportClient } from '@/components/support/PublicSupportClient';
import type { TicketCategory } from '@/lib/support/constants';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Hỗ trợ — InvoCheck',
  description: 'Gửi yêu cầu hỗ trợ, khiếu nại, bảo mật hoặc dữ liệu cá nhân và tra cứu kết quả xử lý bằng mã riêng.',
};

const VALID_CATEGORIES = new Set<TicketCategory>([
  'support',
  'payment',
  'complaint',
  'privacy',
  'security',
]);

export default async function PublicSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; subject?: string }>;
}) {
  const params = await searchParams;
  let isAuthenticated = false;
  try {
    const claims = await getServerAuthClaims();
    isAuthenticated = Boolean(claims?.userId);
  } catch {
    isAuthenticated = false;
  }

  const initialCategory =
    params.category && VALID_CATEGORIES.has(params.category as TicketCategory)
      ? (params.category as TicketCategory)
      : 'support';

  return (
    <LandingMotionProvider>
      <div className="landing-root relative min-h-screen bg-paper text-ink">
        <Navbar isAuthenticated={isAuthenticated} />
        <main id="noi-dung-chinh">
          <PublicSupportClient
            initialCategory={initialCategory}
            initialSubject={params.subject || ''}
          />
        </main>
        <LandingFooter />
      </div>
    </LandingMotionProvider>
  );
}
