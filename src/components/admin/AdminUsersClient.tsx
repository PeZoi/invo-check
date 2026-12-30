'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Crown,
  Gift,
  Lock,
  LockOpen,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  adminGrantBonusAction,
  adminGrantProAction,
  adminSetFreeSlotAction,
  adminToggleUserLockAction,
} from '@/lib/admin/actions';
import { exportRowsToCsv } from '@/lib/admin/csv';
import type { AdminUserRow, PaginatedResult } from '@/lib/admin/types';
import { AdminDataTable } from './AdminDataTable';
import { ConfirmDiffModal, type DiffChangeRow } from './ConfirmDiffModal';
import { AppliedStamp } from './AppliedStamp';
import { Drawer } from '@/components/ui/Drawer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { formatDateDisplay, formatDateTimeDisplay } from '@/lib/utils/format';

interface AdminUsersClientProps {
  initialData: PaginatedResult<AdminUserRow>;
  initialQuery: {
    search: string;
    plan: string;
    filter: string;
    page: number;
  };
}

type PendingAction =
  | {
      type: 'bonus';
      user: AdminUserRow;
      addInvoices: number;
      addReconciliations: number;
    }
  | { type: 'pro'; user: AdminUserRow; days: number }
  | { type: 'free_slot'; user: AdminUserRow; granted: boolean }
  | { type: 'lock'; user: AdminUserRow; locked: boolean };

export function AdminUsersClient({
  initialData,
  initialQuery,
}: AdminUsersClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, startNavTransition] = useTransition();

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [bonusInvInput, setBonusInvInput] = useState('10');
  const [bonusRecInput, setBonusRecInput] = useState('1');
  const [proDaysInput, setProDaysInput] = useState('30');

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const selectedUser = useMemo(
    () => initialData.items.find((u) => u.userId === selectedUserId) ?? null,
    [initialData.items, selectedUserId]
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

  const columns = useMemo<ColumnDef<AdminUserRow, unknown>[]>(
    () => [
      {
        accessorKey: 'username',
        header: 'Username',
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-ink">{u.username}</span>
              {u.isAdmin && (
                <Badge tone="brand">
                  <ShieldCheck className="w-3 h-3" />
                  Admin
                </Badge>
              )}
              {u.lockedAt && <Badge tone="danger">Khoá</Badge>}
            </div>
          );
        },
      },
      {
        accessorKey: 'plan',
        header: 'Gói',
        cell: ({ row }) => {
          const u = row.original;
          if (u.plan === 'pro') {
            return (
              <div className="flex items-center gap-1.5">
                <Badge tone="success">Pro</Badge>
                {u.proEndsAt && (
                  <span className="font-mono text-[11px] text-muted">
                    → {formatDateDisplay(u.proEndsAt.slice(0, 10))}
                  </span>
                )}
              </div>
            );
          }
          return (
            <div className="flex items-center gap-1.5">
              <Badge tone="neutral">Free</Badge>
              {!u.freeGranted && <Badge tone="warning">Hết suất máy</Badge>}
            </div>
          );
        },
      },
      {
        id: 'invoices_usage',
        header: 'Hoá đơn đã dùng',
        cell: ({ row }) => {
          const u = row.original;
          return (
            <span className="font-mono tabular-nums text-ink">
              {u.invoicesUsed}/{u.invoiceLimit ?? '∞'}
              {u.bonusInvoices > 0 && (
                <span className="text-ledger text-[11px] ml-1">
                  (+{u.bonusInvoices})
                </span>
              )}
            </span>
          );
        },
      },
      {
        id: 'reconciles_usage',
        header: 'Đối chiếu đã dùng',
        cell: ({ row }) => {
          const u = row.original;
          return (
            <span className="font-mono tabular-nums text-ink">
              {u.reconciliationsUsed}/{u.reconcileLimit ?? '∞'}
              {u.bonusReconciliations > 0 && (
                <span className="text-ledger text-[11px] ml-1">
                  (+{u.bonusReconciliations})
                </span>
              )}
            </span>
          );
        },
      },
      {
        accessorKey: 'createdAt',
        header: 'Ngày tạo',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateDisplay(row.original.createdAt.slice(0, 10))}
          </span>
        ),
      },
      {
        accessorKey: 'lastActiveAt',
        header: 'Hoạt động cuối',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateTimeDisplay(row.original.lastActiveAt)}
          </span>
        ),
      },
    ],
    []
  );

  const handleExportCsv = () => {
    exportRowsToCsv({
      filename: `invocheck-users-page-${initialData.page}.csv`,
      columns: [
        { header: 'Username', value: (r) => r.username },
        { header: 'Gói', value: (r) => r.plan.toUpperCase() },
        { header: 'Hạn Pro', value: (r) => r.proEndsAt ?? '' },
        { header: 'Hoá đơn đã dùng', value: (r) => r.invoicesUsed },
        { header: 'Lượt tặng HĐ', value: (r) => r.bonusInvoices },
        { header: 'Đối chiếu đã dùng', value: (r) => r.reconciliationsUsed },
        { header: 'Lượt tặng đối chiếu', value: (r) => r.bonusReconciliations },
        { header: 'Suất Free', value: (r) => (r.freeGranted ? 'Có' : 'Không') },
        { header: 'Khoá', value: (r) => (r.lockedAt ? 'Đang khoá' : 'Hoạt động') },
        { header: 'Ngày tạo', value: (r) => r.createdAt },
        { header: 'Hoạt động cuối', value: (r) => r.lastActiveAt },
      ],
      rows: initialData.items,
    });
  };

  const modalConfig = useMemo<{
    title: string;
    changes: DiffChangeRow[];
    confirmLabel: string;
    variant: 'primary' | 'danger';
  } | null>(() => {
    if (!pendingAction) return null;
    const u = pendingAction.user;
    if (pendingAction.type === 'bonus') {
      return {
        title: `Tặng lượt cho ${u.username}`,
        changes: [
          {
            label: 'Lượt tặng hoá đơn',
            before: String(u.bonusInvoices),
            after: String(Math.max(0, u.bonusInvoices + pendingAction.addInvoices)),
          },
          {
            label: 'Lượt tặng đối chiếu',
            before: String(u.bonusReconciliations),
            after: String(
              Math.max(0, u.bonusReconciliations + pendingAction.addReconciliations)
            ),
          },
        ],
        confirmLabel: 'Xác nhận tặng lượt',
        variant: 'primary',
      };
    }
    if (pendingAction.type === 'pro') {
      return {
        title: `Cấp / gia hạn Pro cho ${u.username}`,
        changes: [
          {
            label: 'Hạn Pro hiện tại',
            before: u.proEndsAt ? formatDateDisplay(u.proEndsAt.slice(0, 10)) : 'Free',
            after: `+${pendingAction.days} ngày nối tiếp`,
          },
        ],
        confirmLabel: `Cấp +${pendingAction.days} ngày Pro`,
        variant: 'primary',
      };
    }
    if (pendingAction.type === 'free_slot') {
      return {
        title: `${pendingAction.granted ? 'Mở' : 'Thu hồi'} suất máy Free — ${u.username}`,
        changes: [
          {
            label: 'Suất miễn phí (free_granted)',
            before: u.freeGranted ? 'Được cấp' : 'Bị chặn',
            after: pendingAction.granted ? 'Được cấp' : 'Bị chặn',
          },
        ],
        confirmLabel: pendingAction.granted ? 'Mở suất Free' : 'Tắt suất Free',
        variant: pendingAction.granted ? 'primary' : 'danger',
      };
    }
    return {
      title: `${pendingAction.locked ? 'Khoá' : 'Mở khoá'} tài khoản ${u.username}`,
      changes: [
        {
          label: 'Trạng thái tài khoản',
          before: u.lockedAt ? 'Đang khoá' : 'Hoạt động',
          after: pendingAction.locked ? 'Tạm khoá thao tác ghi' : 'Hoạt động',
        },
      ],
      confirmLabel: pendingAction.locked ? 'Khoá tài khoản' : 'Mở khoá tài khoản',
      variant: pendingAction.locked ? 'danger' : 'primary',
    };
  }, [pendingAction]);

  const executePendingAction = async (reason: string) => {
    if (!pendingAction) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      let res: { ok: boolean; error?: string };
      if (pendingAction.type === 'bonus') {
        res = await adminGrantBonusAction({
          userId: pendingAction.user.userId,
          addInvoices: pendingAction.addInvoices,
          addReconciliations: pendingAction.addReconciliations,
          reason,
        });
      } else if (pendingAction.type === 'pro') {
        res = await adminGrantProAction({
          userId: pendingAction.user.userId,
          days: pendingAction.days,
          reason,
        });
      } else if (pendingAction.type === 'free_slot') {
        res = await adminSetFreeSlotAction({
          userId: pendingAction.user.userId,
          granted: pendingAction.granted,
          reason,
        });
      } else {
        res = await adminToggleUserLockAction({
          userId: pendingAction.user.userId,
          locked: pendingAction.locked,
          reason,
        });
      }

      if (!res.ok) {
        setErrorMsg(res.error || 'Không thể thực hiện thao tác.');
        return;
      }

      setPendingAction(null);
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <AppliedStamp stampKey={stampKey} onDone={() => setStampKey(0)} />

      <div>
        <h1 className="app-page-title">Người dùng</h1>
        <p className="app-subtext mt-1">
          Quản lý trạng thái gói, lượt tặng, suất thiết bị và khoá tài khoản. Chỉ hiển thị số
          lượng — không hiển thị nội dung hoá đơn hay kết quả đối chiếu.
        </p>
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
        searchPlaceholder="Tìm theo username hoặc user_id..."
        isLoading={isNavigating}
        getRowId={(r) => r.userId}
        selectedRowId={selectedUserId}
        onRowClick={(r) => setSelectedUserId(r.userId)}
        onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
        onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
        onExportCsv={handleExportCsv}
        filters={
          <>
            <Select
              size="sm"
              value={initialQuery.plan}
              onChange={(val) => updateUrlParams({ plan: val, page: '1' })}
              ariaLabel="Lọc theo gói"
              className="w-auto min-w-[130px]"
              options={[
                { value: 'all', label: 'Mọi gói' },
                { value: 'pro', label: 'Đang Pro' },
                { value: 'free', label: 'Gói Free' },
              ]}
            />
            <Select
              size="sm"
              value={initialQuery.filter}
              onChange={(val) => updateUrlParams({ filter: val, page: '1' })}
              ariaLabel="Lọc theo trạng thái"
              className="w-auto min-w-[185px]"
              options={[
                { value: 'all', label: 'Mọi trạng thái' },
                { value: 'new_7d', label: 'Mới 7 ngày' },
                { value: 'pro_expiring_7d', label: 'Pro hết hạn ≤ 7 ngày' },
                { value: 'hit_limit', label: 'Chạm hạn mức Free' },
                { value: 'no_free_slot', label: 'Hết suất máy Free' },
                { value: 'locked', label: 'Đang bị khoá' },
              ]}
            />
          </>
        }
      />

      {/* Ngăn chi tiết phải 560px / 280ms */}
      <Drawer
        open={Boolean(selectedUser)}
        onClose={() => setSelectedUserId(null)}
        title={selectedUser ? selectedUser.username : ''}
        subtitle={
          selectedUser ? `ID: ${selectedUser.userId}` : undefined
        }
      >
        {selectedUser && (
          <div className="space-y-6">
            {/* Tổng quan số lượng (không chứa nội dung nghiệp vụ) */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[10px] border border-line bg-paper p-3">
                <div className="text-[11px] font-semibold text-muted uppercase">
                  Hoá đơn (đã dùng / lưu trữ)
                </div>
                <div className="font-mono text-[18px] font-semibold text-ink mt-1 tabular-nums">
                  {selectedUser.invoicesUsed}/{selectedUser.invoiceLimit ?? '∞'}
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  Đang lưu {selectedUser.storedInvoicesCount} · Tặng +{selectedUser.bonusInvoices}
                </div>
              </div>

              <div className="rounded-[10px] border border-line bg-paper p-3">
                <div className="text-[11px] font-semibold text-muted uppercase">
                  Đối chiếu (đã dùng / lưu trữ)
                </div>
                <div className="font-mono text-[18px] font-semibold text-ink mt-1 tabular-nums">
                  {selectedUser.reconciliationsUsed}/{selectedUser.reconcileLimit ?? '∞'}
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  Đang lưu {selectedUser.storedReconciliationsCount} · Tặng +
                  {selectedUser.bonusReconciliations}
                </div>
              </div>

              <div className="rounded-[10px] border border-line bg-paper p-3">
                <div className="text-[11px] font-semibold text-muted uppercase">
                  Thiết bị &amp; Suất Free
                </div>
                <div className="font-mono text-[15px] font-semibold text-ink mt-1">
                  {selectedUser.deviceCount} thiết bị
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  Suất Free: {selectedUser.freeGranted ? 'Đã cấp' : 'Chưa cấp'}
                </div>
              </div>

              <div className="rounded-[10px] border border-line bg-paper p-3">
                <div className="text-[11px] font-semibold text-muted uppercase">
                  Gói &amp; Thanh toán
                </div>
                <div className="font-mono text-[15px] font-semibold text-ink mt-1">
                  {selectedUser.plan === 'pro' ? 'Pro' : 'Free'} ·{' '}
                  {selectedUser.paidOrdersCount} đơn
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  {selectedUser.proEndsAt
                    ? `Hạn: ${formatDateDisplay(selectedUser.proEndsAt.slice(0, 10))}`
                    : 'Chưa có hạn Pro'}
                </div>
              </div>
            </div>

            {selectedUser.lockedAt && (
              <div className="rounded-[10px] border border-stamp-border bg-stamp-soft p-3.5 text-[13px] text-stamp">
                <strong>Đang bị khoá từ {formatDateTimeDisplay(selectedUser.lockedAt)}</strong>
                {selectedUser.lockReason ? ` — ${selectedUser.lockReason}` : ''}
              </div>
            )}

            {/* 1. Tặng lượt */}
            <section className="rounded-[10px] border border-line p-4 space-y-3">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                <Gift className="w-4 h-4 text-ledger" />
                <span>Tặng thêm lượt (bonus)</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] text-muted mb-1">
                    Cộng lượt hoá đơn
                  </label>
                  <input
                    type="number"
                    value={bonusInvInput}
                    onChange={(e) => setBonusInvInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-muted mb-1">
                    Cộng lượt đối chiếu
                  </label>
                  <input
                    type="number"
                    value={bonusRecInput}
                    onChange={(e) => setBonusRecInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-line bg-surface font-mono text-[13px]"
                  />
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setPendingAction({
                    type: 'bonus',
                    user: selectedUser,
                    addInvoices: Math.trunc(Number(bonusInvInput) || 0),
                    addReconciliations: Math.trunc(Number(bonusRecInput) || 0),
                  })
                }
              >
                <Gift className="w-3.5 h-3.5" />
                Tặng lượt
              </Button>
            </section>

            {/* 2. Cấp hoặc gia hạn Pro */}
            <section className="rounded-[10px] border border-line p-4 space-y-3">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                <Crown className="w-4 h-4 text-ledger" />
                <span>Cấp hoặc gia hạn Pro nối tiếp</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[7, 30, 90, 365].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setProDaysInput(String(d))}
                    className="h-8 px-2.5 rounded-[6px] border border-line bg-paper hover:border-ledger font-mono text-[12px] cursor-pointer"
                  >
                    +{d} ngày
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={proDaysInput}
                  onChange={(e) => setProDaysInput(e.target.value)}
                  className="h-8 w-24 px-2.5 rounded-[6px] border border-line bg-surface font-mono text-[12px]"
                />
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  setPendingAction({
                    type: 'pro',
                    user: selectedUser,
                    days: Math.max(1, Math.trunc(Number(proDaysInput) || 30)),
                  })
                }
              >
                <Crown className="w-3.5 h-3.5" />
                Cấp +{Math.max(1, Math.trunc(Number(proDaysInput) || 30))} ngày Pro
              </Button>
            </section>

            {/* 3. Mở suất máy & Khoá tài khoản */}
            <section className="rounded-[10px] border border-line p-4 space-y-3">
              <div className="text-[14px] font-semibold text-ink">
                Suất thiết bị &amp; Trạng thái tài khoản
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setPendingAction({
                      type: 'free_slot',
                      user: selectedUser,
                      granted: !selectedUser.freeGranted,
                    })
                  }
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {selectedUser.freeGranted ? 'Tắt suất Free' : 'Mở suất Free'}
                </Button>

                {selectedUser.lockedAt ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setPendingAction({
                        type: 'lock',
                        user: selectedUser,
                        locked: false,
                      })
                    }
                  >
                    <LockOpen className="w-3.5 h-3.5" />
                    Mở khoá tài khoản
                  </Button>
                ) : (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() =>
                      setPendingAction({
                        type: 'lock',
                        user: selectedUser,
                        locked: true,
                      })
                    }
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Khoá tài khoản
                  </Button>
                )}
              </div>
            </section>
          </div>
        )}
      </Drawer>

      {modalConfig && (
        <ConfirmDiffModal
          open={Boolean(pendingAction)}
          onClose={() => setPendingAction(null)}
          title={modalConfig.title}
          changes={modalConfig.changes}
          confirmLabel={modalConfig.confirmLabel}
          confirmVariant={modalConfig.variant}
          loading={submitting}
          onConfirm={executePendingAction}
        />
      )}
    </div>
  );
}
