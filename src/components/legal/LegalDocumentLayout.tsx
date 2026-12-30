import type { ReactNode } from 'react';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { LandingMotionProvider } from '@/components/landing/LandingMotionProvider';
import { Navbar } from '@/components/landing/Navbar';
import { LandingFooter } from '@/components/landing/LandingFooter';

export interface LegalTocItem {
  id: string;
  label: string;
}

interface LegalDocumentLayoutProps {
  eyebrow: string;
  title: string;
  version: string;
  updatedAt: string;
  summaryPoints: string[];
  toc: LegalTocItem[];
  children: ReactNode;
}

/**
 * Bố cục chung cho 3 trang pháp lý /terms, /privacy, /security (mục 17):
 * - Cột chữ rộng tối đa 720px, body 16px, line-height 1.7.
 * - Mục lục sticky bên trái (mobile thu gọn bằng <details>).
 * - Ngày cập nhật, phiên bản và khung "Tóm tắt 30 giây" ở đầu trang.
 */
export async function LegalDocumentLayout({
  eyebrow,
  title,
  version,
  updatedAt,
  summaryPoints,
  toc,
  children,
}: LegalDocumentLayoutProps) {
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

        <main id="noi-dung-chinh" className="landing-container pt-28 sm:pt-32 pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,720px)] gap-8 lg:gap-12 items-start">
            {/* Mục lục bên trái: sticky trên desktop, thu gọn trên mobile */}
            <aside aria-label="Mục lục tài liệu" className="lg:sticky lg:top-24">
              {/* Mobile collapsible */}
              <details className="lg:hidden rounded-[12px] border border-line bg-surface p-4">
                <summary className="text-[14px] font-semibold text-ink cursor-pointer">
                  Mục lục trang này ({toc.length} mục)
                </summary>
                <ol className="mt-3 space-y-2 border-t border-line pt-3 text-[14px]">
                  {toc.map((item, idx) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        className="text-muted hover:text-ledger transition-colors"
                      >
                        {idx + 1}. {item.label}
                      </a>
                    </li>
                  ))}
                </ol>
              </details>

              {/* Desktop sticky */}
              <nav className="hidden lg:block rounded-[12px] border border-line bg-surface p-4 space-y-2.5">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted font-semibold">
                  MỤC LỤC
                </p>
                <ol className="space-y-2 text-[14px]">
                  {toc.map((item, idx) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        className="block leading-snug text-muted hover:text-ledger transition-colors"
                      >
                        <span className="font-mono text-[12px] text-muted/70 mr-1.5">
                          0{idx + 1}
                        </span>
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </aside>

            {/* Cột nội dung chính: max-w-[720px], body 16px, line-height 1.7 */}
            <article className="max-w-[720px] space-y-8 text-[16px] leading-[1.7] text-ink">
              <header className="space-y-4 pb-6 border-b border-line">
                <p className="landing-eyebrow text-ledger">{eyebrow}</p>
                <h1 className="font-display text-[clamp(2.1rem,4.5vw,3.1rem)] leading-[1.15] font-semibold tracking-[-0.02em] text-ink">
                  {title}
                </h1>
                <div className="flex flex-wrap items-center gap-3 text-[13px] font-mono text-muted">
                  <span className="px-2.5 py-1 rounded-[6px] border border-line bg-surface">
                    Phiên bản: {version}
                  </span>
                  <span className="px-2.5 py-1 rounded-[6px] border border-line bg-surface">
                    Cập nhật: {updatedAt}
                  </span>
                </div>

                {/* Khung Tóm tắt 30 giây */}
                <div className="rounded-[12px] border border-ledger-border bg-ledger-soft/55 p-5 space-y-2.5 mt-4">
                  <p className="font-mono text-[12px] uppercase tracking-[0.1em] text-ledger font-semibold">
                    TÓM TẮT 30 GIÂY
                  </p>
                  <ul className="space-y-1.5 text-[15px] leading-[1.6] text-ink list-disc pl-5">
                    {summaryPoints.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                </div>
              </header>

              <div className="space-y-8">{children}</div>
            </article>
          </div>
        </main>

        <LandingFooter />
      </div>
    </LandingMotionProvider>
  );
}
