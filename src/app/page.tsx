import type { Metadata } from 'next';
import { LANDING_META } from '@/lib/landing-content';
import { LandingMotionProvider } from '@/components/landing/LandingMotionProvider';
import { Navbar } from '@/components/landing/Navbar';
import { HeroSection } from '@/components/landing/HeroSection';
import { PainPointsMarquee } from '@/components/landing/PainPointsMarquee';
import { ProductVideoSection } from '@/components/landing/ProductVideoSection';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { FeaturesBentoSection } from '@/components/landing/FeaturesBentoSection';
import { InteractiveDemoSection } from '@/components/landing/InteractiveDemoSection';
import { SecuritySection } from '@/components/landing/SecuritySection';
import { PricingPreviewSection } from '@/components/landing/PricingPreviewSection';
import { FaqSection } from '@/components/landing/FaqSection';
import { FinalCtaSection } from '@/components/landing/FinalCtaSection';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { getServerAuthClaims } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: LANDING_META.title,
  description: LANDING_META.description,
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: LANDING_META.title,
    description: LANDING_META.description,
    url: '/',
    siteName: LANDING_META.siteName,
    locale: 'vi_VN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: LANDING_META.title,
    description: LANDING_META.description,
  },
};

export default async function HomeLandingPage() {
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
        <a
          href="#noi-dung-chinh"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[8px] focus:bg-ledger focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-surface"
        >
          Chuyển thẳng tới nội dung chính
        </a>

        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-y-0 left-8 z-10 hidden w-px bg-stamp/18 xl:left-12 lg:block"
        />

        <Navbar isAuthenticated={isAuthenticated} />
        <main id="noi-dung-chinh">
          <HeroSection />
          <PainPointsMarquee />
          <ProductVideoSection />
          <HowItWorksSection />
          <FeaturesBentoSection />
          <InteractiveDemoSection />
          <SecuritySection />
          <PricingPreviewSection />
          <FaqSection />
          <FinalCtaSection />
        </main>
        <LandingFooter />
      </div>
    </LandingMotionProvider>
  );
}
