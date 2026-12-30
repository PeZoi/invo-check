'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  FileWarning,
  Laptop,
  Mail,
  ShieldAlert,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { adminSetFreeSlotAction } from '@/lib/admin/actions';
import { adminRemoveInvoiceClaimAction } from '@/lib/admin/phase2-actions';
import { exportRowsToCsv } from '@/lib/admin/csv';
import type {
  AdminSecurityOverview,
  SecurityClaimRow,
  SecurityDeviceRow,
  SecurityEventRow,
} from '@/lib/admin/types';
import { AdminDataTable } from './AdminDataTable';
import { ConfirmDiffModal, type DiffChangeRow } from './ConfirmDiffModal';
import { AppliedStamp } from './AppliedStamp';
import { Drawer } from '@/components/ui/Drawer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDateTimeDisplay, formatNumber } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface AdminSecurityClientProps {
  initialData: AdminSecurityOverview;
  initialQuery: {
    tab: AdminSecurityOverview['tab'];
    search: string;
    page: number;
  };
}

const TABS: Array<{
  key: AdminSecurityOverview['tab'];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'devices', label: 'Máy chạm giới hạn', icon: Laptop },
  { key: 'claims', label: 'Dấu hoá đơn Free', icon: FileWarning },
  { key: 'claim_rejected', label: 'Từ chối trùng HĐ', icon: ShieldAlert },
  { key: 'signin_failed', label: 'Đăng nhập sai', icon: ShieldAlert },
  { key: 'emails', label: 'Email đã gửi', icon: Mail },
];

type PendingSecAction =
  | { type: 'unlock_user'; userId: string; username: string }
  | { type: 'remove_claim'; claimHash: string; username: string };

export function AdminSecurityClient({
  initialData,
  initialQuery,
}: AdminSecurityClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, startNavTransition] = useTransition();

  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingSecAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const selectedDevice = useMemo(
    () => initialData.devices.find((d) => d.deviceId === selectedDeviceId) ?? null,
    [initialData.devices, selectedDeviceId]
  );

  const updateUrlParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v || (k === 'page' && v === '1')) {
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

  const deviceColumns = useMemo<ColumnDef<SecurityDeviceRow, unknown>[]>(
    () => [
      {
        accessorKey: 'shortHash',
        header: 'Mã thiết bị',
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-ink">
            {row.original.shortHash}...
          </span>
        ),
      },
      {
        accessorKey: 'totalAccounts',
        header: 'Tổng tài khoản',
        cell: ({ row }) => (
          <span className="font-mono tabular-nums">{row.original.totalAccounts}</span>
        ),
      },
      {
        accessorKey: 'grantedAccounts',
        header: 'Đã cấp Free',
        cell: ({ row }) => (
          <Badge tone="warning">
            {row.original.grantedAccounts}/{initialData.stats.maxPerDevice}
          </Badge>
        ),
      },
      {
        accessorKey: 'blockedAccounts',
        header: 'Bị chặn suất',
        cell: ({ row }) =>
          row.original.blockedAccounts > 0 ? (
            <Badge tone="danger">{row.original.blockedAccounts} tài khoản</Badge>
          ) : (
            <span className="text-muted">0</span>
          ),
      },
      {
        accessorKey: 'createdAt',
        header: 'Ghi nhận lúc',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateTimeDisplay(row.original.createdAt)}
          </span>
        ),
      },
    ],
    [initialData.stats.maxPerDevice]
  );

  const claimColumns = useMemo<ColumnDef<SecurityClaimRow, unknown>[]>(
    () => [
      {
        accessorKey: 'claimHash',
        header: 'Mã băm SHA-256 hoá đơn',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-ink" title={row.original.claimHash}>
            {row.original.claimHash.slice(0, 24)}...
          </span>
        ),
      },
      {
        accessorKey: 'username',
        header: 'Tài khoản gắn dấu',
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-ink">
            {row.original.username}
          </span>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: 'Ghi dấu lúc',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateTimeDisplay(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Xử lý khiếu nại',
        cell: ({ row }) => (
          <Button
            variant="danger"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setPendingAction({
                type: 'remove_claim',
                claimHash: row.original.claimHash,
                username: row.original.username,
              });
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Gỡ dấu hoá đơn
          </Button>
        ),
      },
    ],
    []
  );

  const eventColumns = useMemo<ColumnDef<SecurityEventRow, unknown>[]>(
    () => [
      {
        accessorKey: 'createdAt',
        header: 'Thời điểm',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateTimeDisplay(row.original.createdAt)}
          </span>
        ),
      },
      {
        accessorKey: 'actorRef',
        header: 'Tài khoản / Đối tượng',
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-ink">
            {row.original.actorRef || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'meta',
        header: 'Chi tiết kỹ thuật',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted max-w-[440px] truncate block">
            {JSON.stringify(row.original.meta)}
          </span>
        ),
      },
    ],
    []
  );

  const handleConfirm = async (reason: string) => {
    if (!pendingAction) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res =
        pendingAction.type === 'unlock_user'
          ? await adminSetFreeSlotAction({
              userId: pendingAction.userId,
              granted: true,
              reason,
            })
          : await adminRemoveInvoiceClaimAction({
              claimHash: pendingAction.claimHash,
              reason,
            });

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setPendingAction(null);
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const confirmChanges: DiffChangeRow[] = pendingAction
    ? pendingAction.type === 'unlock_user'
      ? [
          {
            label: `Mở suất Free cho ${pendingAction.username}`,
            before: 'Bị chặn suất máy',
            after: 'Được cấp suất Free',
          },
        ]
      : [
          {
            label: `Gỡ dấu hoá đơn (${pendingAction.username})`,
            before: `${pendingAction.claimHash.slice(0, 20)}...`,
            after: 'Đã gỡ khỏi invoice_claims',
          },
        ]
    : [];

  return (
    <div className="space-y-5">
      <AppliedStamp stampKey={stampKey} onDone={() => setStampKey(0)} />

      <div>
        <h1 className="app-page-title">Bảo mật &amp; Chống lạm dụng</h1>
        <p className="app-subtext mt-1">
          Theo dõi thiết bị chạm giới hạn Free, dấu băm SHA-256 hoá đơn, đăng nhập sai và
          email đã gửi. Chỉ lưu mã băm &amp; metadata, không lưu nội dung hoá đơn.
        </p>
      </div>

      {/* 4 thẻ số nhanh */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => updateUrlParams({ tab: 'devices', page: '1' })}
          className="text-left rounded-[12px] border border-line bg-surface p-4 hover:border-line-strong cursor-pointer"
        >
          <div className="text-[12px] text-muted font-semibold">Máy chạm giới hạn</div>
          <div className="font-mono text-[24px] font-semibold text-ink mt-1 tabular-nums">
            {formatNumber(initialData.stats.devicesHit)}
          </div>
          <div className="text-[11px] text-muted">
            Ngưỡng: {initialData.stats.maxPerDevice} tài khoản Free/máy
          </div>
        </button>

        <button
          type="button"
          onClick={() => updateUrlParams({ tab: 'claims', page: '1' })}
          className="text-left rounded-[12px] border border-line bg-surface p-4 hover:border-line-strong cursor-pointer"
        >
          <div className="text-[12px] text-muted font-semibold">Dấu hoá đơn SHA-256</div>
          <div className="font-mono text-[24px] font-semibold text-ink mt-1 tabular-nums">
            {formatNumber(initialData.stats.claimsTotal)}
          </div>
          <div className="text-[11px] text-muted">Bấm để tra cứu &amp; gỡ khi khiếu nại</div>
        </button>

        <button
          type="button"
          onClick={() => updateUrlParams({ tab: 'signin_failed', page: '1' })}
          className="text-left rounded-[12px] border border-line bg-surface p-4 hover:border-line-strong cursor-pointer"
        >
          <div className="text-[12px] text-muted font-semibold">Đăng nhập sai (7 ngày)</div>
          <div className="font-mono text-[24px] font-semibold text-amber mt-1 tabular-nums">
            {formatNumber(initialData.stats.signinFailed7d)}
          </div>
          <div className="text-[11px] text-muted">Ghi nhận theo username &amp; IP băm</div>
        </button>

        <button
          type="button"
          onClick={() => updateUrlParams({ tab: 'emails', page: '1' })}
          className="text-left rounded-[12px] border border-line bg-surface p-4 hover:border-line-strong cursor-pointer"
        >
          <div className="text-[12px] text-muted font-semibold">Email đã gửi (7 ngày)</div>
          <div className="font-mono text-[24px] font-semibold text-ledger mt-1 tabular-nums">
            {formatNumber(initialData.stats.emails7d)}
          </div>
          <div className="text-[11px] text-muted">Mã xác minh qua Gmail SMTP</div>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = initialQuery.tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => updateUrlParams({ tab: t.key, q: null, page: '1' })}
              className={cn(
                'h-9 px-3.5 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors',
                active
                  ? 'bg-sidebar-bg text-sidebar-fg font-semibold'
                  : 'border border-line bg-surface text-muted hover:text-ink'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-[10px] border border-stamp-border bg-stamp-soft px-4 py-3 text-[13px] text-stamp">
          {errorMsg}
        </div>
      )}

      {initialQuery.tab === 'devices' && (
        <AdminDataTable
          columns={deviceColumns}
          data={initialData.devices}
          total={initialData.total}
          page={initialData.page}
          pageSize={initialData.pageSize}
          searchValue={initialQuery.search}
          searchPlaceholder="Tìm theo username hoặc mã thiết bị..."
          isLoading={isNavigating}
          getRowId={(r) => r.deviceId}
          selectedRowId={selectedDeviceId}
          onRowClick={(r) => setSelectedDeviceId(r.deviceId)}
          onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
          onPageChange={(p) => updateUrlParams({ page: String(p) })}
          onExportCsv={() =>
            exportRowsToCsv({
              filename: `invocheck-security-devices-p${initialData.page}.csv`,
              columns: [
                { header: 'Device ID', value: (r) => r.deviceId },
                { header: 'Tổng TK', value: (r) => r.totalAccounts },
                { header: 'Đã cấp Free', value: (r) => r.grantedAccounts },
                { header: 'Bị chặn', value: (r) => r.blockedAccounts },
                { header: 'Tạo lúc', value: (r) => r.createdAt },
              ],
              rows: initialData.devices,
            })
          }
        />
      )}

      {initialQuery.tab === 'claims' && (
        <AdminDataTable
          columns={claimColumns}
          data={initialData.claims}
          total={initialData.total}
          page={initialData.page}
          pageSize={initialData.pageSize}
          searchValue={initialQuery.search}
          searchPlaceholder="Tìm theo username hoặc mã băm SHA-256..."
          isLoading={isNavigating}
          getRowId={(r) => r.claimHash}
          onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
          onPageChange={(p) => updateUrlParams({ page: String(p) })}
          onExportCsv={() =>
            exportRowsToCsv({
              filename: `invocheck-invoice-claims-p${initialData.page}.csv`,
              columns: [
                { header: 'Claim Hash', value: (r) => r.claimHash },
                { header: 'Username', value: (r) => r.username },
                { header: 'User ID', value: (r) => r.userId },
                { header: 'Ghi lúc', value: (r) => r.createdAt },
              ],
              rows: initialData.claims,
            })
          }
        />
      )}

      {initialQuery.tab !== 'devices' && initialQuery.tab !== 'claims' && (
        <AdminDataTable
          columns={eventColumns}
          data={initialData.events}
          total={initialData.total}
          page={initialData.page}
          pageSize={initialData.pageSize}
          searchValue={initialQuery.search}
          searchPlaceholder="Tìm theo username hoặc chi tiết..."
          isLoading={isNavigating}
          getRowId={(r) => String(r.id)}
          onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
          onPageChange={(p) => updateUrlParams({ page: String(p) })}
          onExportCsv={() =>
            exportRowsToCsv({
              filename: `invocheck-security-${initialQuery.tab}-p${initialData.page}.csv`,
              columns: [
                { header: 'Thời điểm', value: (r) => r.createdAt },
                { header: 'Loại', value: (r) => r.eventType },
                { header: 'Đối tượng', value: (r) => r.actorRef ?? '' },
                { header: 'Metadata', value: (r) => JSON.stringify(r.meta) },
              ],
              rows: initialData.events,
            })
          }
        />
      )}

      {/* Drawer xem danh sách tài khoản trên thiết bị & mở suất trực tiếp */}
      <Drawer
        open={Boolean(selectedDevice)}
        onClose={() => setSelectedDeviceId(null)}
        title={selectedDevice ? `Thiết bị ${selectedDevice.shortHash}...` : ''}
        subtitle={
          selectedDevice
            ? `${selectedDevice.totalAccounts} tài khoản đã ghi nhận trên thiết bị này`
            : undefined
        }
      >
        {selectedDevice && (
          <div className="space-y-3">
            {selectedDevice.accounts.map((acc) => (
              <div
                key={acc.userId}
                className="rounded-[10px] border border-line bg-paper p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-ink truncate">
                    {acc.username}
                  </div>
                  <div className="text-[11px] font-mono text-muted mt-0.5">
                    Đăng ký máy: {formatDateTimeDisplay(acc.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {acc.currentFreeGranted ? (
                    <Badge tone="success">Có suất Free</Badge>
                  ) : (
                    <>
                      <Badge tone="danger">Chặn suất</Badge>
                      {acc.username !== 'đã xoá' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            setPendingAction({
                              type: 'unlock_user',
                              userId: acc.userId,
                              username: acc.username,
                            })
                          }
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Mở suất
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Drawer>

      <ConfirmDiffModal
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        title={
          pendingAction?.type === 'unlock_user'
            ? 'Xác nhận mở suất Free'
            : 'Xác nhận gỡ dấu hoá đơn (khiếu nại)'
        }
        changes={confirmChanges}
        confirmVariant={pendingAction?.type === 'remove_claim' ? 'danger' : 'primary'}
        loading={busy}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
