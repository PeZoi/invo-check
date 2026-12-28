'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Download,
  FileCheck2,
  FileText,
  HardDrive,
  LayoutDashboard,
  Menu,
  ReceiptText,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { MonthSelector } from './MonthSelector';
import { Button } from '@/components/ui/Button';
import { downloadBackupExcel } from '@/lib/storage/backup';
import { cn } from '@/lib/utils/cn';

interface NavItem {
  href: string;
  label: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Tổng quan',
    title: 'Tổng quan Doanh số & Hoá đơn',
    description: 'Thống kê tổng hợp theo tháng, xu hướng và trạng thái đối chiếu kế toán',
    icon: LayoutDashboard,
  },
  {
    href: '/invoices',
    label: 'Quản lý hoá đơn',
    title: 'Quản lý Hoá đơn PDF',
    description: 'Tải lên hoá đơn PDF đơn/đa trang, quản lý theo mốc thời gian và chỉnh sửa',
    icon: FileText,
  },
  {
    href: '/reconcile',
    label: 'Đối chiếu cuối tháng',
    title: 'Đối chiếu Excel Kế toán',
    description: 'Tải file tổng hợp nhiều sheet, phát hiện thiếu, nhầm người hoặc lệch số tiền',
    icon: FileCheck2,
  },
  {
    href: '/settings',
    label: 'Cài đặt & Sao lưu',
    title: 'Cài đặt & Quản lý Dữ liệu',
    description: 'Thiết lập tên chủ sở hữu, quy tắc đối chiếu và sao lưu localStorage',
    icon: Settings2,
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const {
    invoices,
    settings,
    reconciliationHistory,
    selectedMonth,
    setSelectedMonth,
    availableMonths,
    storageBytes,
  } = useAppData();

  // Route /landing tự quản lý layout độc lập, không dùng sidebar hay topbar của app
  if (pathname === '/landing' || pathname?.startsWith('/landing/')) {
    return <>{children}</>;
  }

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
    ) || NAV_ITEMS[0];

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

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0F1C2E] text-slate-200">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <Link href="/" className="flex items-center gap-3 min-w-0 group">
          <div className="w-9 h-9 rounded-lg bg-[#D97706] text-white flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(217,119,6,0.35)] transition-transform duration-150 group-hover:scale-[1.03]">
            <ReceiptText className="w-4.5 h-4.5" strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-bold text-white leading-tight tracking-tight truncate">
              InvoCheck
            </div>
            <div className="text-[11px] text-slate-400 leading-tight truncate mt-0.5">
              Sổ hoá đơn & Đối chiếu
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto" aria-label="Điều hướng chính">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                'relative flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors',
                isActive
                  ? 'bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-slate-300 hover:bg-white/6 hover:text-white'
              )}
            >
              {isActive && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#F59E0B]"
                  aria-hidden="true"
                />
              )}
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={cn(
                    'w-4 h-4 shrink-0 transition-colors',
                    isActive ? 'text-[#F59E0B]' : 'text-slate-400'
                  )}
                  strokeWidth={1.85}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.href === '/invoices' && (
                <span
                  className={cn(
                    'text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md',
                    isActive
                      ? 'bg-[#F59E0B]/20 text-[#FCD34D] font-semibold'
                      : 'bg-white/8 text-slate-300'
                  )}
                >
                  {monthInvoiceCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Storage & Backup Footer */}
      <div className="p-4 border-t border-white/10 bg-[#0B1523] space-y-3 shrink-0">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
              <HardDrive className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
              Bộ nhớ trình duyệt
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400">
              {formatBytes(storageBytes)}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#F59E0B] rounded-full transition-all duration-300"
              style={{ width: `${Math.max(storageBytes > 0 ? 5 : 0, storagePercent)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Đang lưu cục bộ {invoices.length} hoá đơn.
          </p>
        </div>

        <button
          type="button"
          onClick={handleQuickBackup}
          className="w-full h-8 px-3 rounded-lg border border-white/15 bg-white/6 hover:bg-white/12 text-slate-100 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#F59E0B]" strokeWidth={1.85} />
          Sao lưu Excel nhanh
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F3EE] text-[#101828]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen shadow-[2px_0_16px_rgba(15,28,46,0.08)] z-40">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-[#0F1C2E]/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#F5F3EE]/90 backdrop-blur-md border-b border-[#E5E0D5] px-4 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="lg:hidden p-2 rounded-lg text-[#101828] hover:bg-[#EDEAE2] cursor-pointer"
            >
              <Menu className="w-5 h-5" strokeWidth={1.85} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15px] sm:text-base font-bold text-[#101828] truncate tracking-tight">
                {currentNav.title}
              </h1>
              <p className="hidden md:block text-xs text-[#667085] truncate">
                {currentNav.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <MonthSelector
              value={selectedMonth}
              onChange={setSelectedMonth}
              months={availableMonths}
              allowAll={pathname !== '/reconcile'}
            />
            {pathname !== '/invoices' && (
              <Link href="/invoices?upload=1">
                <Button variant="primary" size="md">
                  <Upload className="w-4 h-4" strokeWidth={1.85} />
                  <span className="hidden sm:inline">Tải PDF hoá đơn</span>
                </Button>
              </Link>
            )}
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-7 max-w-[1560px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
