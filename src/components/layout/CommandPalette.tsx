'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  CornerDownLeft,
  Download,
  FileCheck2,
  FileText,
  LayoutDashboard,
  Moon,
  Search,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { downloadBackupExcel } from '@/lib/storage/backup';
import { applyTheme, loadTheme } from '@/lib/storage/theme';
import {
  formatAccountingMonth,
  formatCurrency,
  normalizeVietnamese,
} from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Thao tác nhanh' | 'Đổi kỳ hoá đơn' | 'Hoá đơn khớp tìm kiếm';
  label: string;
  sublabel?: string;
  meta?: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  onSelect: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const {
    invoices,
    settings,
    reconciliationHistory,
    selectedMonth,
    setSelectedMonth,
    availableMonths,
  } = useAppData();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = normalizeVietnamese(query);

    const actions: PaletteItem[] = [
      {
        id: 'action-upload-pdf',
        group: 'Thao tác nhanh',
        label: 'Tải lên hoá đơn PDF',
        sublabel: 'Mở trang Quản lý hoá đơn và nhận file PDF',
        icon: Upload,
        onSelect: () => {
          router.push('/invoices?upload=1');
          onClose();
        },
      },
      {
        id: 'action-reconcile',
        group: 'Thao tác nhanh',
        label: 'Mở đối chiếu cuối tháng',
        sublabel: 'So khớp hoá đơn PDF với Excel kế toán',
        icon: FileCheck2,
        onSelect: () => {
          router.push('/reconcile');
          onClose();
        },
      },
      {
        id: 'action-backup',
        group: 'Thao tác nhanh',
        label: 'Sao lưu toàn bộ dữ liệu (.xlsx)',
        sublabel: `Tải file sao lưu gồm ${invoices.length} hoá đơn & cài đặt`,
        icon: Download,
        onSelect: () => {
          downloadBackupExcel({
            invoices,
            settings,
            reconciliationHistory,
          });
          onClose();
        },
      },
      {
        id: 'action-toggle-theme',
        group: 'Thao tác nhanh',
        label: 'Chuyển chế độ Sáng / Tối',
        sublabel: 'Dễ nhìn hơn khi làm việc ban đêm',
        icon: Moon,
        onSelect: () => {
          const next = loadTheme() === 'dark' ? 'light' : 'dark';
          applyTheme(next);
          onClose();
        },
      },
      {
        id: 'nav-dashboard',
        group: 'Thao tác nhanh',
        label: 'Đi tới Tổng quan',
        sublabel: 'Xem tiến độ tháng, tổng doanh số & xu hướng 6 tháng',
        icon: LayoutDashboard,
        onSelect: () => {
          router.push('/dashboard');
          onClose();
        },
      },
      {
        id: 'nav-invoices',
        group: 'Thao tác nhanh',
        label: 'Đi tới Quản lý hoá đơn',
        sublabel: `Đang có ${invoices.length} hoá đơn lưu trên trình duyệt`,
        icon: FileText,
        onSelect: () => {
          router.push('/invoices');
          onClose();
        },
      },
      {
        id: 'nav-settings',
        group: 'Thao tác nhanh',
        label: 'Đi tới Cài đặt & Sao lưu',
        sublabel: 'Tên KD mặc định, quy tắc đối chiếu, sao lưu và khôi phục',
        icon: Settings2,
        onSelect: () => {
          router.push('/settings');
          onClose();
        },
      },
    ];

    const filteredActions = q
      ? actions.filter((a) =>
          normalizeVietnamese(`${a.label} ${a.sublabel || ''}`).includes(q)
        )
      : actions.slice(0, 4);

    const periodItems: PaletteItem[] = [
      ...availableMonths.map((ym) => ({
        id: `month-${ym}`,
        group: 'Đổi kỳ hoá đơn' as const,
        label: `Chuyển sang ${formatAccountingMonth(ym)}`,
        sublabel: ym === selectedMonth ? 'Đang xem kỳ này' : `Kỳ ${ym}`,
        meta: `${invoices.filter((i) => i.accountingMonth === ym).length} HĐ`,
        icon: Calendar,
        onSelect: () => {
          setSelectedMonth(ym);
          onClose();
        },
      })),
      {
        id: 'month-ALL',
        group: 'Đổi kỳ hoá đơn' as const,
        label: 'Xem tất cả các tháng',
        sublabel: selectedMonth === 'ALL' ? 'Đang xem tất cả' : 'Lũy kế toàn bộ lịch sử',
        meta: `${invoices.length} HĐ`,
        icon: Calendar,
        onSelect: () => {
          setSelectedMonth('ALL');
          onClose();
        },
      },
    ];

    const filteredPeriods = q
      ? periodItems.filter((p) =>
          normalizeVietnamese(`${p.label} ${p.sublabel || ''}`).includes(q)
        )
      : periodItems.slice(0, 4);

    const matchingInvoices = (
      q
        ? invoices.filter((inv) =>
            normalizeVietnamese(
              `${inv.invoiceNumber} ${inv.invoiceSymbol || ''} ${inv.buyerName} ${inv.buyerTaxCode || ''} ${inv.sourceFileName} ${inv.accountingMonth}`
            ).includes(q)
          )
        : invoices
    ).slice(0, q ? 8 : 4);

    const invoiceItems: PaletteItem[] = matchingInvoices.map((inv) => ({
      id: `inv-${inv.id}`,
      group: 'Hoá đơn khớp tìm kiếm',
      label: `#${inv.invoiceNumber} — ${inv.buyerName || 'Chưa rõ người mua'}`,
      sublabel: `${formatAccountingMonth(inv.accountingMonth)} · ${inv.sourceFileName}`,
      meta: formatCurrency(inv.totalAmount),
      icon: FileText,
      onSelect: () => {
        setSelectedMonth(inv.accountingMonth);
        router.push(`/invoices?focus=${encodeURIComponent(inv.id)}`);
        onClose();
      },
    }));

    // Khi đang gõ tìm kiếm, ưu tiên kết quả hoá đơn lên đầu nếu có
    return q
      ? [...invoiceItems, ...filteredActions, ...filteredPeriods]
      : [...filteredActions, ...filteredPeriods, ...invoiceItems];
  }, [
    query,
    invoices,
    settings,
    reconciliationHistory,
    selectedMonth,
    availableMonths,
    setSelectedMonth,
    router,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex((prev) => (items.length === 0 ? 0 : Math.min(prev, items.length - 1)));
  }, [items.length]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length === 0 ? 0 : (prev - 1 + items.length) % items.length
        );
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items, activeIndex, onClose]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>('[data-active="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  // Nhóm các mục theo thứ tự xuất hiện
  const grouped: Array<{ group: PaletteItem['group']; entries: Array<{ item: PaletteItem; flatIndex: number }> }> = [];
  items.forEach((item, flatIndex) => {
    const existing = grouped.find((g) => g.group === item.group);
    if (existing) {
      existing.entries.push({ item, flatIndex });
    } else {
      grouped.push({ group: item.group, entries: [{ item, flatIndex }] });
    }
  });

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-[#0B120F]/55 backdrop-blur-[2px] px-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Bảng lệnh tìm nhanh"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[600px] rounded-[16px] border border-line-strong bg-surface shadow-[0_24px_56px_-12px_rgb(20_33_28/0.3)] overflow-hidden">
        {/* Ô nhập tìm kiếm */}
        <div className="flex items-center gap-3 px-4 h-14 border-b border-line bg-surface">
          <Search className="w-4 h-4 text-muted shrink-0" strokeWidth={2} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Tìm số hoá đơn, khách hàng, đổi kỳ tháng, tải PDF, sao lưu..."
            className="flex-1 bg-transparent text-[14px] text-ink placeholder:text-muted/70 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xoá từ khoá"
              className="p-1 rounded-[6px] text-muted hover:text-ink hover:bg-paper cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-[6px] border border-line bg-paper font-mono text-[11px] text-muted">
            Esc
          </kbd>
        </div>

        {/* Danh sách kết quả */}
        <div ref={listRef} className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {grouped.length === 0 ? (
            <div className="py-10 px-4 text-center text-[13px] text-muted">
              Không tìm thấy hoá đơn hoặc lệnh phù hợp với &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.group}>
                <div className="px-3 py-1.5 app-col-head">{section.group}</div>
                <div className="space-y-0.5">
                  {section.entries.map(({ item, flatIndex }) => {
                    const Icon = item.icon;
                    const isActive = flatIndex === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-active={isActive ? 'true' : 'false'}
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={item.onSelect}
                        className={cn(
                          'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[8px] text-left transition-colors cursor-pointer',
                          isActive
                            ? 'bg-ledger-soft text-ink'
                            : 'text-ink hover:bg-paper'
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={cn(
                              'w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 border',
                              isActive
                                ? 'bg-ledger-solid text-[#FFFDF8] border-ledger-solid'
                                : 'bg-paper text-muted border-line'
                            )}
                          >
                            <Icon className="w-4 h-4" strokeWidth={1.85} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[14px] font-medium text-ink truncate">
                              {item.label}
                            </div>
                            {item.sublabel && (
                              <div className="text-[12px] text-muted truncate">
                                {item.sublabel}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.meta && (
                            <span className="font-mono tabular-nums text-[12px] font-medium text-ink">
                              {item.meta}
                            </span>
                          )}
                          {isActive && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-ledger" strokeWidth={2} />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Chân bảng lệnh */}
        <div className="px-4 py-2.5 border-t border-line bg-paper flex items-center justify-between text-[12px] text-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-line bg-surface font-mono text-[11px]">
                ↑↓
              </kbd>
              di chuyển
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-line bg-surface font-mono text-[11px]">
                Enter
              </kbd>
              chọn
            </span>
          </div>
          <span>Bảng lệnh InvoCheck</span>
        </div>
      </div>
    </div>
  );
}
