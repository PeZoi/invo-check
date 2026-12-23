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
import { downloadBackupJson } from '@/lib/storage/backup';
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
    downloadBackupJson({
      invoices,
      settings,
      reconciliationHistory,
    });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      {/* Brand Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-[#0F3D5E] text-white flex items-center justify-center shrink-0">
            <ReceiptText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 leading-tight tracking-tight truncate">
              InvoCheck
            </div>
            <div className="text-[11px] text-slate-500 leading-tight truncate">
              Đối chiếu Hoá đơn
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Điều hướng chính">
        <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Phân hệ
        </div>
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
                'flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-md text-sm font-medium transition-colors',
                isActive
                  ? 'bg-[#EDF4F8] text-[#0F3D5E]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={cn(
                    'w-4 h-4 shrink-0',
                    isActive ? 'text-[#0F3D5E]' : 'text-slate-400'
                  )}
                  strokeWidth={1.75}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.href === '/invoices' && (
                <span
                  className={cn(
                    'text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded border',
                    isActive
                      ? 'bg-white text-[#0F3D5E] border-[#BFD5E5]'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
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
      <div className="p-3.5 border-t border-slate-200 bg-slate-50/70 space-y-3 shrink-0">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <HardDrive className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
              Lưu trữ cục bộ
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              {formatBytes(storageBytes)}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-[#0F3D5E] rounded-full transition-all"
              style={{ width: `${Math.max(storageBytes > 0 ? 4 : 0, storagePercent)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            Dữ liệu lưu trực tiếp trên trình duyệt ({invoices.length} hoá đơn).
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleQuickBackup}
          className="w-full"
        >
          <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
          Sao lưu JSON nhanh
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F9FA] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[80vw] h-full border-r border-slate-200">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate tracking-tight">
                {currentNav.title}
              </h1>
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
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span className="hidden sm:inline">Tải PDF hoá đơn</span>
                </Button>
              </Link>
            )}
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
