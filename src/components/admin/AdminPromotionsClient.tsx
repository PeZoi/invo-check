'use client';

import React, { useCallback, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Tag,
  Users,
} from 'lucide-react';
import {
  adminTogglePromotionAction,
  adminUpsertPromotionAction,
  listAdminPromotionUsagesAction,
} from '@/lib/admin/phase2-actions';
import { exportRowsToCsv } from '@/lib/admin/csv';
import type {
  AdminPromotionRow,
  AdminPromotionUsageResult,
  AdminPromotionUsageRow,
  PaginatedResult,
} from '@/lib/admin/types';
import type { BillingCycle } from '@/lib/config/types';
import { AdminDataTable } from './AdminDataTable';
import { ConfirmDiffModal, type DiffChangeRow } from './ConfirmDiffModal';
import { AppliedStamp } from './AppliedStamp';
import { Drawer } from '@/components/ui/Drawer';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { formatCurrency, formatDateTimeDisplay } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface AdminPromotionsClientProps {
  initialData: PaginatedResult<AdminPromotionRow> & {
    maxDiscountPercent: number;
  };
  initialQuery: {
    search: string;
    state: string;
    page: number;
  };
}

const STATE_META: Record<
  AdminPromotionRow['state'],
  { label: string; tone: BadgeTone }
> = {
  running: { label: 'Đang chạy', tone: 'success' },
  upcoming: { label: 'Sắp chạy', tone: 'info' },
  disabled: { label: 'Đang tắt', tone: 'warning' },
  ended: { label: 'Đã hết', tone: 'neutral' },
};

const USAGE_STATUS_META: Record<
  AdminPromotionUsageRow['status'],
  { label: string; tone: BadgeTone }
> = {
  paid: { label: 'Đã thanh toán', tone: 'success' },
  pending: { label: 'Đang giữ lượt', tone: 'warning' },
  review: { label: 'Cần kiểm tra', tone: 'danger' },
  cancelled: { label: 'Đã huỷ · trả lượt', tone: 'neutral' },
  expired: { label: 'Hết hạn · trả lượt', tone: 'neutral' },
};

type UsageStatusFilter = 'all' | 'paid' | 'holding' | 'released';

function toLocalDatetimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultWindow() {
  const start = new Date();
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    startsAt: toLocalDatetimeInput(start.toISOString()),
    endsAt: toLocalDatetimeInput(end.toISOString()),
  };
}

export function AdminPromotionsClient({
  initialData,
  initialQuery,
}: AdminPromotionsClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, startNavTransition] = useTransition();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'config' | 'usages'>('config');
  const [editingPromo, setEditingPromo] = useState<AdminPromotionRow | null>(null);

  // Form state trong Drawer
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'percent' | 'amount'>('percent');
  const [valueStr, setValueStr] = useState('20');
  const [cycleMonth, setCycleMonth] = useState(true);
  const [cycleYear, setCycleYear] = useState(true);
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState('');
  const [maxUsesStr, setMaxUsesStr] = useState('');
  const [perUserStr, setPerUserStr] = useState('1');
  const [enabled, setEnabled] = useState(true);

  // Danh sách người dùng đã dùng khuyến mại trong Drawer
  const [usageStatus, setUsageStatus] = useState<UsageStatusFilter>('all');
  const [usagePage, setUsagePage] = useState(1);
  const [usageData, setUsageData] = useState<AdminPromotionUsageResult | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);
  const usageReqRef = useRef(0);

  const [confirmMode, setConfirmMode] = useState<
    | null
    | { type: 'save' }
    | { type: 'toggle'; promo: AdminPromotionRow; nextEnabled: boolean }
  >(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const fetchUsages = useCallback(
    async (
      promotionId: string,
      status: UsageStatusFilter = 'all',
      page = 1
    ) => {
      const reqId = ++usageReqRef.current;
      setUsageLoading(true);
      setUsageError(null);
      try {
        const res = await listAdminPromotionUsagesAction({
          promotionId,
          status,
          page,
          pageSize: 15,
        });
        if (reqId !== usageReqRef.current) return;
        if (!res.ok) {
          setUsageError(res.error);
          return;
        }
        setUsageData(res.data);
      } finally {
        if (reqId === usageReqRef.current) {
          setUsageLoading(false);
        }
      }
    },
    []
  );

  const updateUrlParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all' || (k === 'page' && v === '1')) {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    const qs = next.toString();
    startNavTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  };

  const openCreateDrawer = () => {
    const win = defaultWindow();
    setEditingPromo(null);
    setDrawerTab('config');
    setCode('');
    setName('');
    setKind('percent');
    setValueStr('20');
    setCycleMonth(true);
    setCycleYear(true);
    setStartsAtLocal(win.startsAt);
    setEndsAtLocal(win.endsAt);
    setMaxUsesStr('');
    setPerUserStr('1');
    setEnabled(false);
    setUsageData(null);
    setUsageError(null);
    setErrorMsg(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = useCallback(
    (promo: AdminPromotionRow, initialTab: 'config' | 'usages' = 'config') => {
      setEditingPromo(promo);
      setDrawerTab(initialTab);
      setCode(promo.code || '');
      setName(promo.name);
      setKind(promo.kind);
      setValueStr(String(promo.value));
      setCycleMonth(promo.cycles.includes('month'));
      setCycleYear(promo.cycles.includes('year'));
      setStartsAtLocal(toLocalDatetimeInput(promo.startsAt));
      setEndsAtLocal(toLocalDatetimeInput(promo.endsAt));
      setMaxUsesStr(promo.maxUses === null ? '' : String(promo.maxUses));
      setPerUserStr(String(promo.perUser));
      setEnabled(promo.enabled);
      setErrorMsg(null);
      setUsageStatus('all');
      setUsagePage(1);
      setUsageData(null);
      setUsageError(null);
      setDrawerOpen(true);

      if (initialTab === 'usages') {
        void fetchUsages(promo.id, 'all', 1);
      }
    },
    [fetchUsages]
  );

  const handleSwitchDrawerTab = (nextTab: 'config' | 'usages') => {
    setDrawerTab(nextTab);
    if (nextTab === 'usages' && editingPromo && !usageData && !usageLoading) {
      void fetchUsages(editingPromo.id, usageStatus, usagePage);
    }
  };

  const handleUsageFilterChange = (nextStatus: UsageStatusFilter) => {
    setUsageStatus(nextStatus);
    setUsagePage(1);
    if (editingPromo) {
      void fetchUsages(editingPromo.id, nextStatus, 1);
    }
  };

  const handleUsagePageChange = (nextPage: number) => {
    setUsagePage(nextPage);
    if (editingPromo) {
      void fetchUsages(editingPromo.id, usageStatus, nextPage);
    }
  };

  const handleExportUsageCsv = () => {
    if (!editingPromo || !usageData || usageData.items.length === 0) return;
    const slug = (editingPromo.code || editingPromo.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    exportRowsToCsv({
      filename: `invocheck-promo-usages-${slug || 'promo'}-p${usageData.page}.csv`,
      columns: [
        { header: 'Mã đơn', value: (r) => `IC${r.orderCode}` },
        { header: 'Username', value: (r) => r.username ?? '(Đã xoá)' },
        { header: 'Chu kỳ', value: (r) => (r.cycle === 'year' ? 'Pro Năm' : 'Pro Tháng') },
        { header: 'Giá gốc', value: (r) => r.listAmount },
        { header: 'Giảm giá', value: (r) => r.discountAmount },
        { header: 'Thực thu', value: (r) => r.amount },
        { header: 'Trạng thái', value: (r) => USAGE_STATUS_META[r.status].label },
        { header: 'Tạo lúc', value: (r) => r.createdAt },
        { header: 'Thanh toán lúc', value: (r) => r.paidAt ?? '' },
      ],
      rows: usageData.items,
    });
  };

  const columns = useMemo<ColumnDef<AdminPromotionRow, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Chương trình',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">{p.name}</span>
              {p.code ? (
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-paper border border-line text-ledger font-semibold">
                  {p.code}
                </span>
              ) : (
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-ledger-soft text-ledger">
                  Tự áp dụng
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'discount',
        header: 'Mức giảm',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <span className="font-mono font-semibold text-ink tabular-nums">
              {p.kind === 'percent' ? `-${p.value}%` : `-${formatCurrency(p.value)}`}
            </span>
          );
        },
      },
      {
        id: 'cycles',
        header: 'Chu kỳ',
        cell: ({ row }) => (
          <span className="text-[12px] text-muted">
            {row.original.cycles
              .map((c) => (c === 'year' ? 'Năm' : 'Tháng'))
              .join(', ')}
          </span>
        ),
      },
      {
        id: 'usage',
        header: 'Lượt dùng',
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums text-ink">
                {p.used}/{p.maxUses ?? '∞'}
                <span className="text-[11px] text-muted ml-1">
                  ({p.perUser}/người)
                </span>
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openEditDrawer(p, 'usages');
                }}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-1.5 py-0.5 text-[11px] font-medium text-ledger hover:border-ledger hover:bg-ledger-soft/60 transition-colors cursor-pointer"
                title="Xem danh sách người dùng đã áp dụng khuyến mại này"
              >
                <Users className="w-3 h-3" />
                Ai dùng
              </button>
            </div>
          );
        },
      },
      {
        accessorKey: 'endsAt',
        header: 'Hiệu lực đến',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateTimeDisplay(row.original.endsAt)}
          </span>
        ),
      },
      {
        accessorKey: 'state',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const meta = STATE_META[row.original.state];
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
    ],
    [openEditDrawer]
  );

  const handleExportCsv = () => {
    exportRowsToCsv({
      filename: `invocheck-promotions-page-${initialData.page}.csv`,
      columns: [
        { header: 'Tên', value: (r) => r.name },
        { header: 'Mã', value: (r) => r.code ?? 'Tự áp dụng' },
        { header: 'Loại', value: (r) => r.kind },
        { header: 'Giá trị', value: (r) => r.value },
        { header: 'Chu kỳ', value: (r) => r.cycles.join(';') },
        { header: 'Đã dùng', value: (r) => r.used },
        { header: 'Giới hạn', value: (r) => r.maxUses ?? 'Không giới hạn' },
        { header: 'Bắt đầu', value: (r) => r.startsAt },
        { header: 'Kết thúc', value: (r) => r.endsAt },
        { header: 'Trạng thái', value: (r) => STATE_META[r.state].label },
      ],
      rows: initialData.items,
    });
  };

  const selectedCycles = useMemo<BillingCycle[]>(() => {
    const arr: BillingCycle[] = [];
    if (cycleMonth) arr.push('month');
    if (cycleYear) arr.push('year');
    return arr;
  }, [cycleMonth, cycleYear]);

  const parsedValue = Math.max(0, Math.trunc(Number(valueStr) || 0));
  const exceedsCap =
    kind === 'percent' && parsedValue > initialData.maxDiscountPercent;

  const confirmChanges = useMemo<DiffChangeRow[]>(() => {
    if (!confirmMode) return [];
    if (confirmMode.type === 'toggle') {
      return [
        {
          label: `Trạng thái "${confirmMode.promo.name}"`,
          before: confirmMode.promo.enabled ? 'Đang bật' : 'Đang tắt',
          after: confirmMode.nextEnabled ? 'Bật' : 'Tắt',
        },
      ];
    }
    return [
      {
        label: 'Chương trình',
        before: editingPromo ? editingPromo.name : 'Tạo mới',
        after: `${name.trim()} (${code.trim() ? code.trim().toUpperCase() : 'Tự áp dụng'})`,
      },
      {
        label: 'Mức giảm',
        before: editingPromo
          ? editingPromo.kind === 'percent'
            ? `${editingPromo.value}%`
            : formatCurrency(editingPromo.value)
          : '—',
        after: kind === 'percent' ? `${parsedValue}%` : formatCurrency(parsedValue),
      },
      {
        label: 'Trạng thái bật',
        before: editingPromo ? (editingPromo.enabled ? 'Bật' : 'Tắt') : '—',
        after: enabled ? 'Bật' : 'Tắt',
      },
    ];
  }, [confirmMode, editingPromo, name, code, kind, parsedValue, enabled]);

  const handleConfirm = async (reason: string) => {
    if (!confirmMode) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (confirmMode.type === 'toggle') {
        const res = await adminTogglePromotionAction({
          id: confirmMode.promo.id,
          enabled: confirmMode.nextEnabled,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
      } else {
        const res = await adminUpsertPromotionAction({
          id: editingPromo?.id ?? null,
          code: code.trim() ? code.trim().toUpperCase() : null,
          name: name.trim(),
          kind,
          value: parsedValue,
          cycles: selectedCycles,
          startsAtIso: new Date(startsAtLocal).toISOString(),
          endsAtIso: new Date(endsAtLocal).toISOString(),
          maxUses:
            maxUsesStr.trim() === ''
              ? null
              : Math.max(1, Math.trunc(Number(maxUsesStr) || 1)),
          perUser: Math.max(1, Math.trunc(Number(perUserStr) || 1)),
          enabled,
          reason,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setDrawerOpen(false);
      }
      setConfirmMode(null);
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const usageTotalPages = usageData
    ? Math.max(1, Math.ceil(usageData.total / usageData.pageSize))
    : 1;

  return (
    <div className="space-y-5">
      <AppliedStamp stampKey={stampKey} onDone={() => setStampKey(0)} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="app-page-title">Khuyến mại &amp; Mã giảm giá</h1>
          <p className="app-subtext mt-1">
            Máy chủ tự chọn duy nhất 1 khuyến mại có lợi nhất, làm tròn xuống nghìn đồng và
            khoá dòng giữ lượt khi tạo đơn.
          </p>
        </div>

        <Button variant="primary" size="md" onClick={openCreateDrawer}>
          <Plus className="w-4 h-4" />
          Tạo khuyến mại
        </Button>
      </div>

      {/* Ghi chú pháp lý khuyến mại */}
      <div className="rounded-[12px] border border-amber-border bg-amber-soft/65 px-4 py-3 flex items-start gap-2.5 text-[13px] text-ink">
        <Scale className="w-4 h-4 text-amber shrink-0 mt-0.5" strokeWidth={2} />
        <div className="leading-relaxed">
          <strong>Nguyên tắc minh bạch &amp; trần giảm giá ({initialData.maxDiscountPercent}%):</strong>{' '}
          Giá gạch ngang hiển thị luôn là giá thật đang áp dụng ngay trước khuyến mại (không dựng
          giá ảo, không đếm ngược giả). Mặc định hệ thống chặn giảm quá 50% —{' '}
          <a
            href="https://vnen.vn/bai-viet/khuyen-mai-2026-bo-tran-giam-gia-50-phan-tram"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold text-ledger"
          >
            Nghị định 239/2026/NĐ-CP
          </a>{' '}
          bỏ trần cũ nhưng{' '}
          <a
            href="https://man.net.vn/nghi-dinh-239-2026-nd-cp-ve-khuyen-mai"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold text-ledger"
          >
            Thông tư 39/2025/TT-BCT
          </a>{' '}
          vẫn còn cách hiểu giữ mức 50%. Hãy hỏi luật sư trước khi nâng trần trong Cài đặt.
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-[10px] border border-stamp-border bg-stamp-soft px-4 py-3 text-[13px] text-stamp">
          {errorMsg}
        </div>
      )}

      <AdminDataTable
        columns={columns}
        data={initialData.items}
        total={initialData.total}
        page={initialData.page}
        pageSize={initialData.pageSize}
        searchValue={initialQuery.search}
        searchPlaceholder="Tìm theo tên chương trình hoặc mã..."
        isLoading={isNavigating}
        getRowId={(r) => r.id}
        selectedRowId={editingPromo?.id ?? null}
        onRowClick={(promo) => openEditDrawer(promo, 'config')}
        onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
        onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
        onExportCsv={handleExportCsv}
        filters={
          <Select
            size="sm"
            value={initialQuery.state}
            onChange={(val) => updateUrlParams({ state: val, page: '1' })}
            ariaLabel="Lọc theo trạng thái"
            className="w-auto min-w-[150px]"
            options={[
              { value: 'all', label: 'Mọi trạng thái' },
              { value: 'running', label: 'Đang chạy' },
              { value: 'upcoming', label: 'Sắp chạy' },
              { value: 'disabled', label: 'Đang tắt' },
              { value: 'ended', label: 'Đã hết' },
            ]}
          />
        }
      />

      {/* Ngăn tạo / sửa khuyến mại & xem ai đã dùng (560px / 280ms) */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingPromo ? editingPromo.name : 'Tạo khuyến mại mới'}
        subtitle={
          editingPromo
            ? `${editingPromo.code ? `Mã ${editingPromo.code}` : 'Tự áp dụng'} · Đã dùng ${editingPromo.used}/${editingPromo.maxUses ?? '∞'} lượt`
            : 'Bỏ trống mã nếu muốn tự động áp dụng trên bảng giá & thanh toán.'
        }
      >
        <div className="space-y-4">
          {editingPromo && (
            <div className="inline-flex w-full rounded-[10px] border border-line bg-paper p-1 gap-1">
              <button
                type="button"
                onClick={() => handleSwitchDrawerTab('config')}
                className={cn(
                  'flex-1 inline-flex items-center justify-center gap-1.5 rounded-[8px] px-3 py-2 text-[13px] font-semibold transition-colors cursor-pointer',
                  drawerTab === 'config'
                    ? 'bg-ink text-white shadow-sm'
                    : 'text-muted hover:text-ink'
                )}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Cấu hình
              </button>
              <button
                type="button"
                onClick={() => handleSwitchDrawerTab('usages')}
                className={cn(
                  'flex-1 inline-flex items-center justify-center gap-1.5 rounded-[8px] px-3 py-2 text-[13px] font-semibold transition-colors cursor-pointer',
                  drawerTab === 'usages'
                    ? 'bg-ink text-white shadow-sm'
                    : 'text-muted hover:text-ink'
                )}
              >
                <Users className="w-3.5 h-3.5" />
                Ai đã dùng
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums leading-none',
                    drawerTab === 'usages'
                      ? 'bg-white/15 text-lime'
                      : 'bg-surface border border-line text-muted'
                  )}
                >
                  {usageData
                    ? usageData.summary.paidCount + usageData.summary.holdingCount
                    : editingPromo.used}
                </span>
              </button>
            </div>
          )}

          {editingPromo && drawerTab === 'usages' ? (
            <div className="space-y-3.5">
              {/* Thẻ tổng hợp lượt dùng */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-[10px] border border-line bg-paper p-2.5">
                  <div className="text-[11px] font-medium text-muted">Đã thanh toán</div>
                  <div className="mt-1 font-mono text-[16px] font-bold text-ledger tabular-nums">
                    {usageData ? usageData.summary.paidCount : '—'}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted tabular-nums truncate">
                    Thu {usageData ? formatCurrency(usageData.summary.totalRevenuePaid) : '—'}
                  </div>
                </div>

                <div className="rounded-[10px] border border-line bg-paper p-2.5">
                  <div className="text-[11px] font-medium text-muted">Đang giữ lượt</div>
                  <div className="mt-1 font-mono text-[16px] font-bold text-ink tabular-nums">
                    {usageData ? usageData.summary.holdingCount : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted tabular-nums truncate">
                    {usageData ? `${usageData.summary.uniqueUsers} tài khoản` : '—'}
                  </div>
                </div>

                <div className="rounded-[10px] border border-line bg-paper p-2.5">
                  <div className="text-[11px] font-medium text-muted">Tổng đã giảm</div>
                  <div className="mt-1 font-mono text-[14px] font-bold text-ink tabular-nums truncate">
                    {usageData ? formatCurrency(usageData.summary.totalDiscountPaid) : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted tabular-nums truncate">
                    {usageData ? `${usageData.summary.releasedCount} đơn trả lượt` : '—'}
                  </div>
                </div>
              </div>

              {/* Thanh lọc & xuất CSV */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Select
                  size="sm"
                  value={usageStatus}
                  ariaLabel="Lọc trạng thái đơn áp mã"
                  className="w-auto min-w-[165px]"
                  triggerClassName="h-9 sm:h-9"
                  onChange={(val) =>
                    handleUsageFilterChange(val as UsageStatusFilter)
                  }
                  options={[
                    { value: 'all', label: 'Mọi trạng thái' },
                    { value: 'paid', label: 'Đã thanh toán' },
                    { value: 'holding', label: 'Đang giữ lượt' },
                    { value: 'released', label: 'Huỷ / hết hạn (trả lượt)' },
                  ]}
                />

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={usageLoading}
                    onClick={() =>
                      void fetchUsages(editingPromo.id, usageStatus, usagePage)
                    }
                  >
                    <RefreshCw
                      className={cn('w-3.5 h-3.5', usageLoading && 'animate-spin')}
                    />
                    Tải lại
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!usageData || usageData.items.length === 0}
                    onClick={handleExportUsageCsv}
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              {usageError && (
                <div className="rounded-[10px] border border-stamp-border bg-stamp-soft p-3 text-[12px] text-stamp leading-relaxed">
                  {usageError}
                </div>
              )}

              {usageLoading && !usageData ? (
                <div className="rounded-[10px] border border-line bg-paper py-10 flex flex-col items-center justify-center gap-2 text-[13px] text-muted">
                  <Loader2 className="w-5 h-5 animate-spin text-ledger" />
                  Đang tải danh sách người dùng...
                </div>
              ) : usageData && usageData.items.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-line bg-paper py-10 px-4 text-center text-[13px] text-muted">
                  Chưa có tài khoản nào sử dụng chương trình khuyến mại này
                  {usageStatus !== 'all' ? ' ở trạng thái đã chọn' : ''}.
                </div>
              ) : usageData ? (
                <div className="space-y-2">
                  {usageData.items.map((u) => {
                    const statusMeta = USAGE_STATUS_META[u.status];
                    return (
                      <div
                        key={u.orderCode}
                        className="rounded-[10px] border border-line bg-surface p-3 hover:border-line-strong transition-colors"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {u.username ? (
                              <Link
                                href={`/admin/users?q=${encodeURIComponent(u.username)}`}
                                className="inline-flex items-center gap-1 font-mono text-[13px] font-semibold text-ink hover:text-ledger transition-colors truncate"
                                title="Mở tài khoản trong /admin/users"
                              >
                                {u.username}
                                <ExternalLink className="w-3 h-3 text-muted shrink-0" />
                              </Link>
                            ) : (
                              <span className="font-mono text-[13px] text-muted italic">
                                Tài khoản đã xoá
                              </span>
                            )}
                            <span className="text-line-strong">·</span>
                            <Link
                              href={`/admin/orders?q=${u.orderCode}`}
                              className="inline-flex items-center gap-0.5 font-mono text-[12px] font-semibold text-ledger hover:underline shrink-0"
                              title="Mở chi tiết đơn trong /admin/orders"
                            >
                              IC{u.orderCode}
                            </Link>
                          </div>

                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-muted">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
                            <span className="font-sans text-ink font-medium">
                              {u.cycle === 'year' ? 'Pro Năm' : 'Pro Tháng'}
                            </span>
                            <span>Gốc {formatCurrency(u.listAmount)}</span>
                            <span className="text-stamp font-semibold">
                              -{formatCurrency(u.discountAmount)}
                            </span>
                            <span className="text-ledger font-semibold">
                              → {formatCurrency(u.amount)}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] tabular-nums">
                            {u.paidAt
                              ? `TT ${formatDateTimeDisplay(u.paidAt)}`
                              : `Tạo ${formatDateTimeDisplay(u.createdAt)}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {/* Phân trang danh sách lượt dùng */}
                  {usageData.total > usageData.pageSize && (
                    <div className="pt-2 flex items-center justify-between text-[12px] text-muted">
                      <span className="font-mono tabular-nums">
                        Trang {usageData.page}/{usageTotalPages} ({usageData.total} đơn)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={usageLoading || usageData.page <= 1}
                          onClick={() => handleUsagePageChange(usageData.page - 1)}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          Trước
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={usageLoading || usageData.page >= usageTotalPages}
                          onClick={() => handleUsagePageChange(usageData.page + 1)}
                        >
                          Sau
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}

              <p className="text-[11.5px] text-muted pt-1 border-t border-line">
                Chỉ hiển thị metadata đơn hàng và username — không truy cập hoá đơn hay kết quả
                đối chiếu của người dùng.
              </p>
            </div>
          ) : (
            <>
              {editingPromo && (
                <div className="rounded-[10px] border border-line bg-paper p-3.5 flex items-center justify-between gap-2">
                  <div className="text-[13px]">
                    <span className="text-muted">Trạng thái hiện tại:</span>{' '}
                    <Badge tone={STATE_META[editingPromo.state].tone}>
                      {STATE_META[editingPromo.state].label}
                    </Badge>
                  </div>
                  <Button
                    variant={editingPromo.enabled ? 'danger' : 'primary'}
                    size="sm"
                    onClick={() =>
                      setConfirmMode({
                        type: 'toggle',
                        promo: editingPromo,
                        nextEnabled: !editingPromo.enabled,
                      })
                    }
                  >
                    <Power className="w-3.5 h-3.5" />
                    {editingPromo.enabled ? 'Tắt nhanh' : 'Bật ngay'}
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Tên chương trình <span className="text-stamp">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Ưu đãi mùa quyết toán Q1"
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface text-[13px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Mã giảm giá (bỏ trống = tự áp dụng không cần nhập mã)
                  </label>
                  <div className="relative">
                    <Tag className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="Để trống hoặc nhập vd: QUYETTOAN20"
                      className="w-full h-9 pl-8 pr-3 rounded-[8px] border border-line bg-surface font-mono text-[13px] uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Kiểu giảm
                  </label>
                  <Select
                    size="sm"
                    value={kind}
                    ariaLabel="Chọn kiểu giảm giá"
                    triggerClassName="h-9 sm:h-9"
                    onChange={(val) => setKind(val as 'percent' | 'amount')}
                    options={[
                      { value: 'percent', label: 'Theo phần trăm (%)' },
                      { value: 'amount', label: 'Theo số tiền (VNĐ)' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Giá trị ({kind === 'percent' ? '%' : 'VNĐ'})
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={valueStr}
                    onChange={(e) => setValueStr(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
              </div>

              {exceedsCap && (
                <div className="rounded-[8px] border border-stamp-border bg-stamp-soft p-3 text-[12px] text-stamp flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Mức giảm {parsedValue}% vượt trần tối đa hiện tại (
                    {initialData.maxDiscountPercent}%). Máy chủ sẽ từ chối lưu trừ khi bạn nâng
                    trần trong Cài đặt sau khi tham khảo luật sư.
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-muted">
                  Áp dụng cho chu kỳ
                </label>
                <div className="flex items-center gap-4 text-[13px]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cycleMonth}
                      onChange={(e) => setCycleMonth(e.target.checked)}
                      className="w-4 h-4 accent-ledger"
                    />
                    Pro Tháng
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cycleYear}
                      onChange={(e) => setCycleYear(e.target.checked)}
                      className="w-4 h-4 accent-ledger"
                    />
                    Pro Năm
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Bắt đầu từ
                  </label>
                  <input
                    type="datetime-local"
                    value={startsAtLocal}
                    onChange={(e) => setStartsAtLocal(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Kết thúc lúc
                  </label>
                  <input
                    type="datetime-local"
                    value={endsAtLocal}
                    onChange={(e) => setEndsAtLocal(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Tổng số lượt tối đa (trống = không giới hạn)
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Không giới hạn"
                    value={maxUsesStr}
                    onChange={(e) => setMaxUsesStr(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-muted mb-1">
                    Số lượt mỗi người dùng
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={perUserStr}
                    onChange={(e) => setPerUserStr(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-[13px] font-medium text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="w-4 h-4 accent-ledger"
                />
                Kích hoạt chương trình ngay khi đến thời gian bắt đầu
              </label>

              <div className="pt-3 border-t border-line flex items-center justify-end gap-2">
                <Button variant="secondary" size="md" onClick={() => setDrawerOpen(false)}>
                  Đóng
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  disabled={
                    !name.trim() ||
                    parsedValue <= 0 ||
                    selectedCycles.length === 0 ||
                    !startsAtLocal ||
                    !endsAtLocal ||
                    exceedsCap
                  }
                  onClick={() => setConfirmMode({ type: 'save' })}
                >
                  {editingPromo ? 'Lưu thay đổi' : 'Tạo khuyến mại'}
                </Button>
              </div>
            </>
          )}
        </div>
      </Drawer>

      <ConfirmDiffModal
        open={Boolean(confirmMode)}
        onClose={() => setConfirmMode(null)}
        title={
          confirmMode?.type === 'toggle'
            ? `${confirmMode.nextEnabled ? 'Bật' : 'Tắt'} khuyến mại`
            : editingPromo
              ? 'Xác nhận cập nhật khuyến mại'
              : 'Xác nhận tạo khuyến mại mới'
        }
        changes={confirmChanges}
        confirmVariant={
          confirmMode?.type === 'toggle' && !confirmMode.nextEnabled
            ? 'danger'
            : 'primary'
        }
        loading={saving}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
