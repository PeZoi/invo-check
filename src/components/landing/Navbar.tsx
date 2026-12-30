'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
} from 'motion/react';
import { LEDGER_EASE, NAVBAR_CONTENT } from '@/lib/landing-content';
import type { TopAnnouncementConfig } from '@/lib/config/types';
import { TopAnnouncementBanner } from '@/components/layout/TopAnnouncementBanner';
import { useSafeReducedMotion } from '@/components/landing/useSafeReducedMotion';
import { cn } from '@/lib/utils/cn';

function InvoCheckLogoMark({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Tờ hoá đơn giấy bo góc chuẩn mực */}
      <rect
        x="3.5"
        y="2.5"
        width="21"
        height="23"
        rx="4"
        fill="#FFFDF8"
        stroke="#14211C"
        strokeWidth="1.6"
      />
      {/* Đường kẻ dòng sổ cái mảnh */}
      <line
        x1="8"
        y1="8.5"
        x2="16.5"
        y2="8.5"
        stroke="#DCD8CC"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="8"
        y1="12.5"
        x2="14"
        y2="12.5"
        stroke="#DCD8CC"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Đường lề đỏ mảnh */}
      <line
        x1="6.5"
        y1="3.5"
        x2="6.5"
        y2="24.5"
        stroke="#B5341F"
        strokeOpacity="0.35"
        strokeWidth="1"
      />
      {/* Dấu tick tự vẽ màu ledger */}
      <motion.path
        d="M9.5 18.2L12.8 21.3L19.8 14.2"
        stroke="#0F5C45"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { duration: 0.75, delay: 0.2, ease: LEDGER_EASE }
        }
      />
    </svg>
  );
}

export function Navbar({
  isAuthenticated = false,
  announcement,
}: {
  isAuthenticated?: boolean;
  announcement?: TopAnnouncementConfig;
}) {
  const pathname = usePathname();
  const isHomeLanding = pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const shouldReduceMotion = useSafeReducedMotion();

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  const closeMenu = () => {
    setMobileOpen(false);
    menuButtonRef.current?.focus();
  };

  return (
    <>
      <div className="sticky top-0 z-50 w-full">
        {announcement && <TopAnnouncementBanner announcement={announcement} />}
        <header
          className={cn(
            'relative w-full transition-colors duration-200',
            scrolled
              ? 'h-[60px] border-b border-line bg-paper'
              : 'h-16 border-b border-transparent bg-paper/95 backdrop-blur-sm md:h-[72px]'
          )}
        >
        <div className="landing-container flex h-full items-center justify-between gap-4">
          {/* Logo */}
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[8px] pr-1 text-ink transition-opacity duration-150 hover:opacity-85"
          >
            <InvoCheckLogoMark reducedMotion={shouldReduceMotion} />
            <span className="font-display text-[21px] font-semibold tracking-[-0.02em] text-ink">
              {NAVBAR_CONTENT.brandName}
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-7 lg:flex"
          >
            {NAVBAR_CONTENT.links.map((link) =>
              isHomeLanding ? (
                <a
                  key={link.href}
                  href={link.href}
                  className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-muted transition-colors duration-150 hover:text-ink"
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.href}
                  href={`/${link.href}`}
                  className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-muted transition-colors duration-150 hover:text-ink"
                >
                  {link.label}
                </Link>
              )
            )}
          </nav>

          {/* Desktop CTA & Mobile Trigger */}
          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Link
                href="/app"
                className={cn(
                  'landing-btn-text hidden items-center justify-center gap-2 rounded-[8px] border border-ink bg-ink px-5 text-surface transition-colors duration-150 hover:bg-ledger hover:border-ledger sm:inline-flex',
                  scrolled ? 'h-11' : 'h-12 px-6'
                )}
              >
                <span>Vào ứng dụng</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className={cn(
                    'hidden items-center justify-center rounded-[8px] px-4 text-[15px] font-medium text-ink transition-colors duration-150 hover:text-ledger sm:inline-flex',
                    scrolled ? 'h-11' : 'h-12'
                  )}
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/sign-up"
                  className={cn(
                    'landing-btn-text hidden items-center justify-center gap-2 rounded-[8px] border border-ink bg-ink px-5 text-surface transition-colors duration-150 hover:bg-ledger hover:border-ledger sm:inline-flex',
                    scrolled ? 'h-11' : 'h-12 px-6'
                  )}
                >
                  <span>Đăng ký miễn phí</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </Link>
              </>
            )}

            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen}
              aria-controls="landing-mobile-menu"
              aria-label={NAVBAR_CONTENT.openMenuLabel}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-line bg-surface text-ink transition-colors duration-150 hover:border-ledger hover:text-ledger lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Thanh tiến trình cuộn 2px màu ledger */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-transparent"
        >
          <motion.div
            className="h-full origin-left bg-ledger"
            style={{ scaleX: shouldReduceMotion ? scrollYProgress : scaleX }}
          />
        </div>
        </header>
      </div>

      {/* Menu Mobile toàn màn hình */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="landing-mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng InvoCheck"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: 0.2, ease: LEDGER_EASE }}
            className="fixed inset-0 z-[60] flex flex-col bg-paper lg:hidden"
          >
            {/* Header trong menu mobile */}
            <div className="landing-container flex h-16 items-center justify-between border-b border-line">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] items-center gap-2.5 text-ink"
              >
                <InvoCheckLogoMark reducedMotion={true} />
                <span className="font-display text-[21px] font-semibold tracking-[-0.02em]">
                  {NAVBAR_CONTENT.brandName}
                </span>
              </Link>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeMenu}
                aria-label={NAVBAR_CONTENT.closeMenuLabel}
                className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-line bg-surface text-ink transition-colors duration-150 hover:border-ledger hover:text-ledger cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
              </button>
            </div>

            {/* Danh sách link trượt vào lần lượt */}
            <nav
              aria-label="Điều hướng di động"
              className="landing-container flex flex-1 flex-col justify-center gap-2 py-8"
            >
              {NAVBAR_CONTENT.links.map((link, index) => (
                <motion.div
                  key={link.href}
                  initial={
                    shouldReduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }
                  }
                  animate={{ opacity: 1, x: 0 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { duration: 0.35, delay: 0.05 + index * 0.07, ease: LEDGER_EASE }
                  }
                >
                  {isHomeLanding ? (
                    <a
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[56px] items-center justify-between border-b border-line py-3 font-display text-[26px] font-semibold tracking-[-0.015em] text-ink transition-colors duration-150 hover:text-ledger"
                    >
                      <span>{link.label}</span>
                      <span className="font-landing-mono text-xs text-muted tabular-nums">
                        0{index + 1}
                      </span>
                    </a>
                  ) : (
                    <Link
                      href={`/${link.href}`}
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[56px] items-center justify-between border-b border-line py-3 font-display text-[26px] font-semibold tracking-[-0.015em] text-ink transition-colors duration-150 hover:text-ledger"
                    >
                      <span>{link.label}</span>
                      <span className="font-landing-mono text-xs text-muted tabular-nums">
                        0{index + 1}
                      </span>
                    </Link>
                  )}
                </motion.div>
              ))}

              <motion.div
                initial={
                  shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }
                }
                animate={{ opacity: 1, y: 0 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.35, delay: 0.36, ease: LEDGER_EASE }
                }
                className="mt-8 space-y-3"
              >
                {isAuthenticated ? (
                  <Link
                    href="/app"
                    onClick={() => setMobileOpen(false)}
                    className="landing-btn-text flex h-12 w-full items-center justify-center gap-2 rounded-[8px] bg-ledger px-6 text-surface transition-colors duration-150 hover:bg-[#0B4936]"
                  >
                    <span>Vào ứng dụng</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/sign-up"
                      onClick={() => setMobileOpen(false)}
                      className="landing-btn-text flex h-12 w-full items-center justify-center gap-2 rounded-[8px] bg-ledger px-6 text-surface transition-colors duration-150 hover:bg-[#0B4936]"
                    >
                      <span>Đăng ký miễn phí</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    </Link>
                    <Link
                      href="/sign-in"
                      onClick={() => setMobileOpen(false)}
                      className="landing-btn-text flex h-12 w-full items-center justify-center gap-2 rounded-[8px] border border-line bg-surface px-6 text-ink transition-colors duration-150 hover:border-ink"
                    >
                      <span>Đăng nhập</span>
                    </Link>
                  </>
                )}
              </motion.div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
