'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MotionConfig, motion } from 'motion/react';
import {
  Download,
  FileCheck2,
  FileText,
  HardDrive,
  LayoutDashboard,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Search,
  Settings2,
  Sun,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { markVisited } from '@/lib/storage/adapter';
import { downloadBackupExcel } from '@/lib/storage/backup';
import { applyTheme, loadTheme, type AppTheme } from '@/lib/storage/theme';
import { cn } from '@/lib/utils/cn';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Tổng quan',
    shortLabel: 'Tổng quan',
    icon: LayoutDashboard,
  },
  {
    href: '/invoices',
    label: 'Quản lý hoá đơn',
    shortLabel: 'Hoá đơn',
    icon: FileText,
  },
  {
    href: '/reconcile',
    label: 'Đối chiếu cuối tháng',
    shortLabel: 'Đối chiếu',
    icon: FileCheck2,
  },
  {
    href: '/settings',
    label: 'Cài đặt & Sao lưu',
    shortLabel: 'Cài đặt',
    icon: Settings2,
  },
];

const SIDEBAR_STORAGE_KEY = 'invocheck:ui:sidebarCollapsed';
const LEDGER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [theme, setTheme] = useState<AppTheme>('light');

  const {
    invoices,
    settings,
    reconciliationHistory,
    selectedMonth,
    storageBytes,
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

  // Route "/" (chuyển hướng lần đầu) và "/landing" tự quản lý layout độc lập
  useEffect(() => {
    if (pathname && pathname !== '/' && !pathname.startsWith('/landing')) {
      markVisited();
    }
  }, [pathname]);

  if (pathname === '/' || pathname === '/landing' || pathname?.startsWith('/landing/')) {
    return <>{children}</>;
  }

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

  const storagePercent = Math.min(100, Math.round((storageBytes / (5 * 1024 * 1024)) * 100));

  const handleQuickBackup = () => {
    downloadBackupExcel({
      invoices,
      settings,
      reconciliationHistory,
    });
  };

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
              href="/dashboard"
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
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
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
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0',
                        isActive ? 'text-[#FFFDF8]' : 'text-sidebar-fg/70'
                      )}
                      strokeWidth={1.9}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && item.href === '/invoices' && (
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

          {/* Footer bộ nhớ, chuyển Sáng/Tối & sao lưu */}
          <div className="p-3 border-t border-white/10 space-y-2.5 shrink-0">
            {sidebarCollapsed ? (
              <div className="flex flex-col items-center gap-2">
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
                  onClick={handleQuickBackup}
                  aria-label="Sao lưu Excel nhanh"
                  title={`Sao lưu Excel nhanh (${invoices.length} HĐ · ${formatBytes(storageBytes)})`}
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
              </div>
            ) : (
              <>
                <div className="space-y-1.5 px-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-sidebar-fg/80">
                      <HardDrive className="w-3.5 h-3.5 text-sidebar-fg/60" strokeWidth={1.75} />
                      Bộ nhớ cục bộ
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-sidebar-fg/70">
                      {formatBytes(storageBytes)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
                    <div
                      className="h-full bg-lime rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(storageBytes > 0 ? 4 : 0, storagePercent)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-sidebar-fg/65">
                    {invoices.length} hoá đơn lưu trên trình duyệt
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleQuickBackup}
                    className="flex-1 h-9 px-3 rounded-[8px] border border-white/18 bg-white/8 hover:bg-white/15 text-sidebar-fg text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.85} />
                    Sao lưu
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={
                      theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'
                    }
                    title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối (làm khuya)'}
                    className="w-9 h-9 rounded-[8px] border border-white/18 bg-white/8 hover:bg-white/15 text-sidebar-fg inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4" strokeWidth={1.85} />
                    ) : (
                      <Moon className="w-4 h-4" strokeWidth={1.85} />
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Mobile Top Bar gọn */}
        <div className="lg:hidden flex items-center justify-between gap-3 px-4 h-14 bg-sidebar-bg text-sidebar-fg border-b border-white/10 shrink-0">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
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
              onClick={handleQuickBackup}
              aria-label="Sao lưu Excel nhanh"
              className="h-9 w-9 rounded-[8px] border border-white/18 bg-white/8 text-sidebar-fg inline-flex items-center justify-center cursor-pointer"
            >
              <Download className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>
        </div>

        {/* Main Content Area — rộng tối đa 1360px, căn giữa, không có header sticky đè nội dung */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: LEDGER_EASE }}
            >
              {children}
            </motion.div>
          </main>
        </div>

        {/* Mobile Bottom Navigation — 4 mục cố định dưới đáy */}
        <nav
          aria-label="Điều hướng di động"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line shadow-[0_-4px_16px_rgb(20_33_28/0.06)]"
        >
          <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
            {NAV_ITEMS.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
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
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.1 : 1.75} />
                  <span className="truncate max-w-full px-1">{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Bảng lệnh Ctrl/Cmd + K */}
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </div>
    </MotionConfig>
  );
}
