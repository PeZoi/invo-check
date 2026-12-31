'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import {
  Crown,
  Download,
  FileCheck2,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { signOutAction } from '@/lib/auth/actions';
import { applyTheme, loadTheme, type AppTheme } from '@/lib/storage/theme';
import { clearLegacyBrowserData } from '@/lib/storage/adapter';
import { cn } from '@/lib/utils/cn';
import { formatDateDisplay } from '@/lib/utils/format';
import { CommandPalette } from './CommandPalette';
import { AppStatusBanners } from './AppStatusBanners';
import { GuestActionSheet } from '@/components/preview/GuestActionSheet';
import {
  AppCheckoutSkeleton,
  AppDashboardSkeleton,
  AppInvoicesSkeleton,
  AppReconcileSkeleton,
  AppSettingsSkeleton,
  AdminTableSkeleton,
} from '@/components/ui/PageSkeletons';

function renderAppPendingSkeleton(href: string) {
  if (href === '/app') return <AppDashboardSkeleton />;
  if (href.startsWith('/app/invoices')) return <AppInvoicesSkeleton />;
  if (href.startsWith('/app/reconcile')) return <AppReconcileSkeleton />;
  if (href.startsWith('/app/settings')) return <AppSettingsSkeleton />;
  if (href.startsWith('/app/checkout')) return <AppCheckoutSkeleton />;
  if (href.startsWith('/app/support')) {
    return <AdminTableSkeleton rows={5} showActionButton />;
  }
  return <AppDashboardSkeleton />;
}

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/app',
    label: 'Tổng quan',
    shortLabel: 'Tổng quan',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: '/app/invoices',
    label: 'Quản lý hoá đơn',
    shortLabel: 'Hoá đơn',
    icon: FileText,
  },
  {
    href: '/app/reconcile',
    label: 'Đối chiếu cuối tháng',
    shortLabel: 'Đối chiếu',
    icon: FileCheck2,
  },
  {
    href: '/app/settings',
    label: 'Cài đặt & Tài khoản',
    shortLabel: 'Cài đặt',
    icon: Settings2,
  },
];

const SIDEBAR_STORAGE_KEY = 'invocheck:ui:sidebarCollapsed';
const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [theme, setTheme] = useState<AppTheme>('light');

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const timer = window.setTimeout(() => setPendingHref(null), 12000);
    return () => window.clearTimeout(timer);
  }, [pendingHref]);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    if (pathname !== href) {
      setPendingHref(href);
    }
  };

  const {
    authenticated,
    account,
    plan,
    runtimeConfig,
    invoices,
    selectedMonth,
    triggerServerBackupDownload,
  } = useAppData();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === '1') setSidebarCollapsed(true);
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
    const initialTheme = loadTheme();
    setTheme(initialTheme);
    document.documentElement.classList.toggle('dark', initialTheme === 'dark');

    // Tự động dọn sạch dữ liệu nghiệp vụ cũ từng lưu trong localStorage / IndexedDB
    void clearLegacyBrowserData();

    const handleThemeEvent = () => setTheme(loadTheme());
    window.addEventListener('invocheck:theme-updated', handleThemeEvent);
    return () => window.removeEventListener('invocheck:theme-updated', handleThemeEvent);
  }, []);

  const toggleTheme = () => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
  };

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  const isNavItemActive = (item: NavItem) => {
    const effectivePath = pendingHref ?? pathname;
    if (item.exact) return effectivePath === item.href;
    return effectivePath === item.href || effectivePath.startsWith(`${item.href}/`);
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Bỏ qua
      }
      return next;
    });
  };

  const monthInvoiceCount =
    selectedMonth === 'ALL'
      ? invoices.length
      : invoices.filter((inv) => inv.accountingMonth === selectedMonth).length;

  // Thanh hạn mức Free: đầy dần 500ms; còn <= 20% đổi màu amber (mục 9)
  const invoicePercent =
    plan.invoicesLimit === null
      ? 0
      : Math.min(100, Math.round((plan.invoicesUsed / Math.max(1, plan.invoicesLimit)) * 100));
  const invoiceLow = !plan.isPro && plan.invoicesLimit !== null && invoicePercent >= 80;
  const reconcilePercent =
    plan.reconciliationsLimit === null
      ? 0
      : Math.min(
          100,
          Math.round((plan.reconciliationsUsed / Math.max(1, plan.reconciliationsLimit)) * 100)
        );
  const reconcileLow =
    !plan.isPro &&
    plan.reconciliationsLimit !== null &&
    plan.reconciliationsUsed >= plan.reconciliationsLimit;

  const freeInvLabel =
    runtimeConfig.plans.free.invoiceLimit === null
      ? 'không giới hạn HĐ'
      : `${runtimeConfig.plans.free.invoiceLimit} HĐ`;
  const freeRecLabel =
    runtimeConfig.plans.free.reconcileLimit === null
      ? 'không giới hạn đối chiếu'
      : `${runtimeConfig.plans.free.reconcileLimit} lượt đối chiếu`;

  const proEndDateText = plan.proEndsAt
    ? formatDateDisplay(plan.proEndsAt.slice(0, 10))
    : null;

  return (
    <MotionConfig reducedMotion="user" transition={{ ease: LEDGER_EASE }}>
      <div className="min-h-screen flex flex-col lg:flex-row bg-paper text-ink">
        {/* Desktop Sidebar: 240px, thu gọn còn 72px, nền màu mực sâu cố định */}
        <aside
          className={cn(
            'hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-sidebar-bg text-sidebar-fg border-r border-white/10 z-30 transition-[width] duration-200',
            sidebarCollapsed ? 'w-[72px]' : 'w-[240px]'
          )}
        >
          {/* Brand + Nút thu gọn */}
          <div
            className={cn(
              'h-16 flex items-center border-b border-white/10 shrink-0',
              sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
            )}
          >
            <Link
              href="/app"
              className="flex items-center gap-2.5 min-w-0 group focus-visible:outline-lime"
              title="InvoCheck — Bàn soát sổ"
            >
              <div className="w-9 h-9 rounded-[8px] bg-ledger-solid text-[#FFFDF8] flex items-center justify-center shrink-0">
                <ReceiptText className="w-5 h-5" strokeWidth={1.9} aria-hidden="true" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-sidebar-fg leading-tight tracking-tight truncate">
                    InvoCheck
                  </div>
                  <div className="text-[11px] text-sidebar-fg/65 leading-tight truncate mt-0.5">
                    Bàn soát sổ hoá đơn
                  </div>
                </div>
              )}
            </Link>

            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Thu gọn thanh bên"
                title="Thu gọn thanh bên"
                className="p-1.5 rounded-[8px] text-sidebar-fg/65 hover:text-sidebar-fg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.85} />
              </button>
            )}
          </div>

          {/* Nút tìm nhanh Ctrl/Cmd + K */}
          <div className="pt-4 pb-2 px-3 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Mở bảng lệnh tìm nhanh (Ctrl+K)"
              title="Tìm nhanh (Ctrl+K)"
              className={cn(
                'w-full h-10 rounded-[8px] border border-white/15 bg-white/6 hover:bg-white/12 text-sidebar-fg/80 hover:text-sidebar-fg transition-colors cursor-pointer flex items-center',
                sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3 gap-2'
              )}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Search className="w-4 h-4 shrink-0 text-sidebar-fg/70" strokeWidth={1.85} />
                {!sidebarCollapsed && (
                  <span className="text-[13px] truncate">Tìm nhanh...</span>
                )}
              </span>
              {!sidebarCollapsed && (
                <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white/10 text-sidebar-fg/70">
                  Ctrl K
                </kbd>
              )}
            </button>
          </div>

          {/* Navigation với nền trượt spring 500/40 */}
          <nav
            className="flex-1 px-3 py-2 space-y-1 overflow-y-auto"
            aria-label="Điều hướng chính"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = isNavItemActive(item);
              const isPendingItem = pendingHref === item.href && pathname !== item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.href)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative flex items-center rounded-[8px] h-10 text-[14px] font-medium transition-colors',
                    sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3 gap-2.5',
                    isActive
                      ? 'text-[#FFFDF8]'
                      : 'text-sidebar-fg/75 hover:text-sidebar-fg hover:bg-white/6'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                      className="absolute inset-0 rounded-[8px] bg-ledger-solid"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={cn(
                      'relative z-10 flex items-center min-w-0',
                      sidebarCollapsed ? 'justify-center' : 'gap-2.5'
                    )}
                  >
                    {isPendingItem ? (
                      <Loader2 className="w-4 h-4 shrink-0 text-[#FFFDF8] animate-spin" />
                    ) : (
                      <Icon
                        className={cn(
                          'w-4 h-4 shrink-0',
                          isActive ? 'text-[#FFFDF8]' : 'text-sidebar-fg/70'
                        )}
                        strokeWidth={1.9}
                      />
                    )}
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && item.href === '/app/invoices' && (
                    <span
                      className={cn(
                        'relative z-10 font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-[6px]',
                        isActive
                          ? 'bg-white/20 text-[#FFFDF8] font-medium'
                          : 'bg-white/10 text-sidebar-fg/80'
                      )}
                    >
                      {monthInvoiceCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Footer: Thẻ gói (Plan Card), Sao lưu Excel nhanh, Sáng/Tối & Tài khoản */}
          <div className="p-3 border-t border-white/10 space-y-2.5 shrink-0">
            {sidebarCollapsed ? (
              <div className="flex flex-col items-center gap-2">
                <Link
                  href="/pricing"
                  aria-label={plan.isPro ? 'Gói Pro' : 'Nâng cấp gói Pro'}
                  title={
                    plan.isPro
                      ? `Gói Pro${proEndDateText ? ` · Hạn ${proEndDateText}` : ''}`
                      : `Gói Free (${plan.invoicesUsed}/${plan.invoicesLimit ?? '∞'} HĐ · ${plan.reconciliationsUsed}/${plan.reconciliationsLimit ?? '∞'} đối chiếu)`
                  }
                  className={cn(
                    'w-10 h-10 rounded-[8px] flex items-center justify-center transition-colors',
                    plan.isPro
                      ? 'bg-lime/20 text-lime'
                      : 'border border-white/15 bg-white/8 hover:bg-white/15 text-sidebar-fg'
                  )}
                >
                  <Crown className="w-4 h-4" strokeWidth={1.9} />
                </Link>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
                  title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
                  className="w-10 h-10 rounded-[8px] text-sidebar-fg/75 hover:text-sidebar-fg hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4" strokeWidth={1.85} />
                  ) : (
                    <Moon className="w-4 h-4" strokeWidth={1.85} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void triggerServerBackupDownload()}
                  aria-label="Sao lưu Excel nhanh"
                  title={`Sao lưu Excel nhanh (${invoices.length} HĐ)`}
                  className="w-10 h-10 rounded-[8px] border border-white/15 bg-white/6 hover:bg-white/14 text-sidebar-fg flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-label="Mở rộng thanh bên"
                  title="Mở rộng thanh bên"
                  className="w-10 h-10 rounded-[8px] text-sidebar-fg/70 hover:text-sidebar-fg hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <PanelLeftOpen className="w-4 h-4" strokeWidth={1.85} />
                </button>
                {authenticated && account ? (
                  <form action={signOutAction}>
                    <button
                      type="submit"
                      aria-label={`Đăng xuất (${account.username})`}
                      title={`Đăng xuất (${account.username})`}
                      className="w-10 h-10 rounded-[8px] text-sidebar-fg/70 hover:text-sidebar-fg hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" strokeWidth={1.85} />
                    </button>
                  </form>
                ) : (
                  <Link
                    href="/sign-in"
                    aria-label="Đăng nhập"
                    title="Đăng nhập"
                    className="w-10 h-10 rounded-[8px] bg-ledger-solid text-[#FFFDF8] flex items-center justify-center transition-colors"
                  >
                    <LogIn className="w-4 h-4" strokeWidth={1.85} />
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {/* 1. Thẻ gói gọn gàng */}
                {authenticated ? (
                  plan.isPro ? (
                    <Link
                      href="/app/settings#settings-billing"
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                          return;
                        }
                        if (pathname === '/app/settings') {
                          window.dispatchEvent(
                            new CustomEvent('invocheck:settings-tab', { detail: 'billing' })
                          );
                        } else {
                          handleNavClick(e, '/app/settings');
                        }
                      }}
                      className="group block rounded-[9px] border border-lime/25 bg-lime/[0.07] hover:bg-lime/[0.12] px-2.5 py-2 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-sidebar-fg">
                          <Crown className="w-3.5 h-3.5 text-lime shrink-0" strokeWidth={2} />
                          <span>Gói Pro</span>
                        </span>
                        <span className="text-[11px] font-medium text-lime/90 group-hover:text-lime transition-colors">
                          Gia hạn →
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-sidebar-fg/70 truncate">
                        Hạn{' '}
                        <span className="font-mono text-sidebar-fg/95">
                          {proEndDateText || 'Đang hoạt động'}
                        </span>
                        <span className="mx-1 text-white/25">·</span>
                        <span>Không giới hạn</span>
                      </p>
                    </Link>
                  ) : (
                    <div className="rounded-[9px] border border-white/12 bg-white/[0.05] px-2.5 py-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-sidebar-fg">
                          <Sparkles className="w-3.5 h-3.5 text-sidebar-fg/70" strokeWidth={1.9} />
                          <span>Gói Free</span>
                        </span>
                        {!plan.freeGranted ? (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#EBB84D]/20 text-[#EBB84D] font-semibold">
                            HẾT SUẤT
                          </span>
                        ) : (
                          <Link
                            href="/pricing"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-lime hover:underline"
                          >
                            <Crown className="w-3 h-3" strokeWidth={2.1} />
                            <span>Nâng Pro</span>
                          </Link>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-sidebar-fg/65">Hoá đơn</span>
                            <span
                              className={cn(
                                'font-mono tabular-nums font-medium',
                                invoiceLow ? 'text-[#EBB84D]' : 'text-sidebar-fg/90'
                              )}
                            >
                              {plan.invoicesUsed}/{plan.invoicesLimit ?? '∞'}
                            </span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-white/12 overflow-hidden">
                            <motion.div
                              initial={prefersReduced ? false : { width: 0 }}
                              animate={{
                                width: `${Math.max(plan.invoicesUsed > 0 ? 6 : 0, invoicePercent)}%`,
                              }}
                              transition={{ duration: 0.5, ease: LEDGER_EASE }}
                              className={cn(
                                'h-full rounded-full',
                                invoiceLow ? 'bg-[#EBB84D]' : 'bg-lime'
                              )}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-sidebar-fg/65">Đối chiếu</span>
                            <span
                              className={cn(
                                'font-mono tabular-nums font-medium',
                                reconcileLow ? 'text-[#EBB84D]' : 'text-sidebar-fg/90'
                              )}
                            >
                              {plan.reconciliationsUsed}/{plan.reconciliationsLimit ?? '∞'}
                            </span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-white/12 overflow-hidden">
                            <motion.div
                              initial={prefersReduced ? false : { width: 0 }}
                              animate={{
                                width: `${Math.max(plan.reconciliationsUsed > 0 ? 12 : 0, reconcilePercent)}%`,
                              }}
                              transition={{ duration: 0.5, ease: LEDGER_EASE }}
                              className={cn(
                                'h-full rounded-full',
                                reconcileLow ? 'bg-[#EBB84D]' : 'bg-lime'
                              )}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="rounded-[9px] border border-white/12 bg-white/[0.05] px-2.5 py-2">
                    <div className="text-[12px] font-semibold text-sidebar-fg">
                      Bản xem trước
                    </div>
                    <p className="text-[11px] text-sidebar-fg/65 mt-0.5 leading-snug">
                      Đăng nhập để lưu {freeInvLabel} &amp; {freeRecLabel} miễn phí.
                    </p>
                  </div>
                )}

                {/* 2. Hàng công cụ nhanh gọn trong 1 dòng: Sao lưu · Hỗ trợ · Admin · Sáng/Tối */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void triggerServerBackupDownload()}
                    title="Sao lưu toàn bộ dữ liệu ra file Excel"
                    className="flex-1 h-8 px-2.5 rounded-[7px] border border-white/12 bg-white/[0.06] hover:bg-white/12 text-sidebar-fg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
                    <span>Sao lưu</span>
                  </button>

                  {authenticated && (
                    <Link
                      href="/app/support"
                      title="Hỗ trợ & Ticket"
                      aria-label="Hỗ trợ"
                      className="w-8 h-8 rounded-[7px] border border-white/12 bg-white/[0.06] hover:bg-white/12 text-sidebar-fg/80 hover:text-sidebar-fg inline-flex items-center justify-center transition-colors shrink-0"
                    >
                      <LifeBuoy className="w-3.5 h-3.5" strokeWidth={1.85} />
                    </Link>
                  )}

                  {authenticated && account?.isAdmin && (
                    <Link
                      href="/admin"
                      title="Khu vực Quản trị (/admin)"
                      aria-label="Khu vực Quản trị"
                      className="w-8 h-8 rounded-[7px] border border-lime/25 bg-lime/10 hover:bg-lime/20 text-lime inline-flex items-center justify-center transition-colors shrink-0"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.9} />
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={
                      theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'
                    }
                    title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối (làm khuya)'}
                    className="w-8 h-8 rounded-[7px] border border-white/12 bg-white/[0.06] hover:bg-white/12 text-sidebar-fg/80 hover:text-sidebar-fg inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5" strokeWidth={1.85} />
                    ) : (
                      <Moon className="w-3.5 h-3.5" strokeWidth={1.85} />
                    )}
                  </button>
                </div>

                {/* 3. Tài khoản + Đăng xuất gọn cuối sidebar */}
                <div className="pt-2 border-t border-white/10">
                  {authenticated && account ? (
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-white/12 text-sidebar-fg text-[11px] font-semibold uppercase flex items-center justify-center shrink-0">
                          {account.username.slice(0, 1)}
                        </span>
                        <span
                          className="text-[12px] font-medium text-sidebar-fg/90 truncate font-mono"
                          title={account.username}
                        >
                          {account.username}
                        </span>
                      </div>
                      <form action={signOutAction}>
                        <button
                          type="submit"
                          title="Đăng xuất"
                          aria-label="Đăng xuất"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] text-sidebar-fg/65 hover:text-sidebar-fg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                        >
                          <LogOut className="w-3.5 h-3.5" strokeWidth={1.85} />
                          <span>Thoát</span>
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <Link
                        href="/sign-in"
                        className="flex-1 h-8 px-2.5 rounded-[7px] bg-ledger-solid hover:bg-ledger-hover text-[#FFFDF8] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5" strokeWidth={1.9} />
                        Đăng nhập
                      </Link>
                      <Link
                        href="/sign-up"
                        className="h-8 px-2.5 rounded-[7px] border border-white/15 bg-white/8 hover:bg-white/15 text-sidebar-fg text-[12px] font-medium inline-flex items-center justify-center transition-colors"
                      >
                        Đăng ký
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Top Bar gọn */}
        <div className="lg:hidden flex items-center justify-between gap-3 px-4 h-14 bg-sidebar-bg text-sidebar-fg border-b border-white/10 shrink-0">
          <Link href="/app" className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-ledger-solid text-[#FFFDF8] flex items-center justify-center shrink-0">
              <ReceiptText className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-sidebar-fg truncate">
              InvoCheck
            </span>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Tìm nhanh hoá đơn hoặc lệnh"
              className="h-9 px-2.5 rounded-[8px] border border-white/18 bg-white/8 text-sidebar-fg text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-4 h-4" strokeWidth={1.85} />
              <span>Tìm</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
              className="h-9 w-9 rounded-[8px] border border-white/18 bg-white/8 text-sidebar-fg inline-flex items-center justify-center cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" strokeWidth={1.85} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.85} />
              )}
            </button>
            <button
              type="button"
              onClick={() => void triggerServerBackupDownload()}
              aria-label="Sao lưu Excel nhanh"
              className="h-9 w-9 rounded-[8px] border border-white/18 bg-white/8 text-sidebar-fg inline-flex items-center justify-center cursor-pointer"
            >
              <Download className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10">
            <AppStatusBanners />
            {pendingHref && pendingHref !== pathname ? (
              renderAppPendingSkeleton(pendingHref)
            ) : (
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: LEDGER_EASE }}
              >
                {children}
              </motion.div>
            )}
          </main>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Điều hướng di động"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line shadow-[0_-4px_16px_rgb(20_33_28/0.06)]"
        >
          <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
            {NAV_ITEMS.map((item) => {
              const isActive = isNavItemActive(item);
              const isPendingItem = pendingHref === item.href && pathname !== item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.href)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                    isActive ? 'text-ledger font-semibold' : 'text-muted'
                  )}
                >
                  {isActive && (
                    <span
                      className="absolute top-0 inset-x-4 h-[2px] rounded-b-full bg-ledger"
                      aria-hidden="true"
                    />
                  )}
                  {isPendingItem ? (
                    <Loader2 className="w-5 h-5 animate-spin text-ledger" />
                  ) : (
                    <Icon className="w-5 h-5" strokeWidth={isActive ? 2.1 : 1.75} />
                  )}
                  <span className="truncate max-w-full px-1">{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Bảng lệnh Ctrl/Cmd + K */}
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

        {/* Tờ đăng nhập trượt lên 280ms cho chế độ xem trước khách */}
        <GuestActionSheet />
      </div>
    </MotionConfig>
  );
}
