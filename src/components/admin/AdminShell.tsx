'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  CreditCard,
  FileClock,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Percent,
  ReceiptText,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { signOutAction } from '@/lib/auth/actions';
import { applyTheme, loadTheme, type AppTheme } from '@/lib/storage/theme';
import {
  AdminOverviewSkeleton,
  AdminSplitCardsSkeleton,
  AdminTableSkeleton,
} from '@/components/ui/PageSkeletons';
import { cn } from '@/lib/utils/cn';

function renderAdminPendingSkeleton(href: string) {
  if (href === '/admin') return <AdminOverviewSkeleton />;
  if (href === '/admin/promotions') {
    return <AdminTableSkeleton rows={6} showBanner showActionButton />;
  }
  if (href === '/admin/security') {
    return <AdminSplitCardsSkeleton statCards={4} />;
  }
  if (
    href === '/admin/plans' ||
    href === '/admin/content' ||
    href === '/admin/settings'
  ) {
    return <AdminSplitCardsSkeleton />;
  }
  return <AdminTableSkeleton rows={8} />;
}

const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface AdminNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  exact?: boolean;
  badgeKey?: 'reviewOrders' | 'overdueTickets';
}

interface AdminNavGroup {
  title: string;
  items: AdminNavItem[];
}

const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    title: 'Vận hành',
    items: [
      { href: '/admin', label: 'Tổng quan', icon: LayoutDashboard, exact: true },
      { href: '/admin/users', label: 'Người dùng', icon: Users },
      {
        href: '/admin/orders',
        label: 'Đơn hàng',
        icon: CreditCard,
        badgeKey: 'reviewOrders',
      },
      {
        href: '/admin/tickets',
        label: 'Ticket',
        icon: LifeBuoy,
        badgeKey: 'overdueTickets',
      },
    ],
  },
  {
    title: 'Kinh doanh & Nội dung',
    items: [
      { href: '/admin/plans', label: 'Gói & Giá', icon: SlidersHorizontal },
      { href: '/admin/promotions', label: 'Khuyến mại', icon: Percent },
      { href: '/admin/content', label: 'Nội dung', icon: FileText },
    ],
  },
  {
    title: 'Hệ thống',
    items: [
      { href: '/admin/security', label: 'Bảo mật', icon: ShieldAlert },
      { href: '/admin/settings', label: 'Cài đặt', icon: Settings2 },
      { href: '/admin/audit', label: 'Nhật ký', icon: FileClock },
    ],
  },
];

export interface AdminShellProps {
  username: string;
  counts?: {
    reviewOrders: number;
    overdueTickets: number;
  };
  children: React.ReactNode;
}

export function AdminShell({ username, counts, children }: AdminShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
    href: string,
    onNavigate?: () => void
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    if (pathname !== href) {
      setPendingHref(href);
    }
    onNavigate?.();
  };

  useEffect(() => {
    const initial = loadTheme();
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  const toggleTheme = () => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
  };

  const isActive = (item: AdminNavItem) => {
    const effectivePath = pendingHref ?? pathname;
    if (item.exact) return effectivePath === item.href;
    return effectivePath === item.href || effectivePath.startsWith(`${item.href}/`);
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          <div className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-sidebar-fg/45">
            {group.title}
          </div>
          {group.items.map((item) => {
            const active = isActive(item);
            const isPendingItem = pendingHref === item.href && pathname !== item.href;
            const Icon = item.icon;
            const badgeCount =
              item.badgeKey === 'reviewOrders'
                ? counts?.reviewOrders ?? 0
                : item.badgeKey === 'overdueTickets'
                  ? counts?.overdueTickets ?? 0
                  : 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href, onNavigate)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center justify-between gap-2 h-9 px-2.5 rounded-[8px] text-[13px] font-medium transition-colors',
                  active
                    ? 'bg-white/12 text-[#FFFDF8]'
                    : 'text-sidebar-fg/72 hover:text-sidebar-fg hover:bg-white/6'
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-lime"
                  />
                )}
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  {isPendingItem ? (
                    <Loader2 className="w-4 h-4 shrink-0 text-lime animate-spin" />
                  ) : (
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0',
                        active ? 'text-lime' : 'text-sidebar-fg/65'
                      )}
                      strokeWidth={1.9}
                    />
                  )}
                  <span className="truncate">{item.label}</span>
                </span>

                {badgeCount > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded bg-stamp-solid text-[#FFFDF8]">
                    {badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <MotionConfig reducedMotion="user" transition={{ ease: LEDGER_EASE }}>
      <div className="min-h-screen flex flex-col lg:flex-row bg-paper text-ink">
        {/* Desktop Sidebar — nền ink cố định, nhãn ADMIN màu lime */}
        <aside className="hidden lg:flex flex-col w-[240px] shrink-0 sticky top-0 h-screen bg-sidebar-bg text-sidebar-fg border-r border-white/10 z-30">
          <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
            <Link href="/admin" className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[8px] bg-ledger-solid text-[#FFFDF8] flex items-center justify-center shrink-0">
                <ReceiptText className="w-4 h-4" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[14px] font-semibold text-sidebar-fg tracking-tight">
                    InvoCheck
                  </span>
                  <span className="font-mono text-[10px] font-bold tracking-[0.12em] px-1.5 py-0.5 rounded bg-lime text-[#14211C] uppercase">
                    ADMIN
                  </span>
                </div>
                <div className="text-[11px] text-sidebar-fg/55 truncate">
                  Bảng điều khiển vận hành
                </div>
              </div>
            </Link>
          </div>

          {renderNavLinks()}

          <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <Link
                href="/app"
                className="flex-1 h-8 px-2.5 rounded-[7px] border border-white/12 bg-white/[0.06] hover:bg-white/12 text-sidebar-fg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Về ứng dụng</span>
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
                className="w-8 h-8 rounded-[7px] border border-white/12 bg-white/[0.06] hover:bg-white/12 text-sidebar-fg/80 hover:text-sidebar-fg inline-flex items-center justify-center cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 px-0.5">
              <span
                className="font-mono text-[12px] text-sidebar-fg/85 truncate"
                title={username}
              >
                {username}
              </span>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] text-sidebar-fg/65 hover:text-sidebar-fg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Thoát</span>
                </button>
              </form>
            </div>
          </div>
        </aside>

        {/* Mobile Header */}
        <div className="lg:hidden sticky top-0 z-40 h-14 px-4 bg-sidebar-bg text-sidebar-fg border-b border-white/10 flex items-center justify-between gap-3">
          <Link href="/admin" className="flex items-center gap-2">
            <span className="text-[15px] font-semibold">InvoCheck</span>
            <span className="font-mono text-[10px] font-bold tracking-[0.12em] px-1.5 py-0.5 rounded bg-lime text-[#14211C] uppercase">
              ADMIN
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Đổi giao diện sáng tối"
              className="w-9 h-9 rounded-[8px] border border-white/15 bg-white/8 inline-flex items-center justify-center cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Mở menu quản trị"
              className="w-9 h-9 rounded-[8px] border border-white/15 bg-white/8 inline-flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 top-14 z-40 bg-sidebar-bg text-sidebar-fg flex flex-col">
            {renderNavLinks(() => setMobileMenuOpen(false))}
            <div className="p-4 border-t border-white/10 flex items-center justify-between">
              <Link
                href="/app"
                onClick={() => setMobileMenuOpen(false)}
                className="text-[13px] text-lime font-medium inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                Về ứng dụng
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="text-[13px] text-sidebar-fg/75 hover:text-sidebar-fg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Đăng xuất
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Main workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {pendingHref && pendingHref !== pathname ? (
              renderAdminPendingSkeleton(pendingHref)
            ) : (
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: LEDGER_EASE }}
              >
                {children}
              </motion.div>
            )}
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
