import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Be_Vietnam_Pro, Fraunces, IBM_Plex_Mono } from 'next/font/google';
import { LANDING_META } from '@/lib/landing-content';
import { LandingMotionProvider } from '@/components/landing/LandingMotionProvider';

const fraunces = Fraunces({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-fraunces',
  display: 'swap',
});

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://invo-check.vercel.app'),
  title: LANDING_META.title,
  description: LANDING_META.description,
  alternates: {
    canonical: '/landing',
  },
  openGraph: {
    title: LANDING_META.title,
    description: LANDING_META.description,
    url: LANDING_META.url,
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

export default function LandingLayout({ children }: { children: ReactNode }) {
  return (
    <LandingMotionProvider>
      <div
        className={`${fraunces.variable} ${beVietnamPro.variable} ${ibmPlexMono.variable} landing-root relative min-h-screen bg-paper text-ink selection:bg-ledger-soft selection:text-ink`}
      >
        {/* Skip link hỗ trợ bàn phím */}
        <a
          href="#noi-dung-chinh"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[8px] focus:bg-ledger focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-surface"
        >
          Chuyển thẳng tới nội dung chính
        </a>

        {/* Đường lề đỏ dọc mảnh kiểu sổ cái giấy (chỉ hiển thị trên desktop) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-y-0 left-8 z-10 hidden w-px bg-stamp/18 xl:left-12 lg:block"
        />

        {children}
      </div>
    </LandingMotionProvider>
  );
}
