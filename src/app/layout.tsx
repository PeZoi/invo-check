import type { Metadata } from 'next';
import { Be_Vietnam_Pro, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { AppDataProvider } from '@/context/AppDataContext';
import { AppShell } from '@/components/layout/AppShell';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans-app',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono-app',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'InvoCheck — Quản lý Hoá đơn & Đối chiếu Kế toán Cuối tháng',
  description:
    'Công cụ quản lý hoá đơn PDF đa trang, thống kê doanh số đa tháng và đối chiếu tự động với file Excel tổng hợp của kế toán.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${beVietnamPro.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="antialiased bg-paper text-ink"
        suppressHydrationWarning
      >
        <AppDataProvider>
          <AppShell>{children}</AppShell>
        </AppDataProvider>
      </body>
    </html>
  );
}
