import { Navbar } from '@/components/landing/Navbar';
import { HeroSection } from '@/components/landing/HeroSection';
import { PainPointsMarquee } from '@/components/landing/PainPointsMarquee';
import { ProductVideoSection } from '@/components/landing/ProductVideoSection';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { FeaturesBentoSection } from '@/components/landing/FeaturesBentoSection';
import { InteractiveDemoSection } from '@/components/landing/InteractiveDemoSection';
import { SecuritySection } from '@/components/landing/SecuritySection';
import { FaqSection } from '@/components/landing/FaqSection';
import { FinalCtaSection } from '@/components/landing/FinalCtaSection';
import { LandingFooter } from '@/components/landing/LandingFooter';

export default function LandingPage() {
  return (
    <>
      <Navbar />
      <main id="noi-dung-chinh">
        <HeroSection />
        <PainPointsMarquee />
        <ProductVideoSection />
        <HowItWorksSection />
        <FeaturesBentoSection />
        <InteractiveDemoSection />
        <SecuritySection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </>
  );
}
