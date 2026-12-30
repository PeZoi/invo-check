'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { exportRowsToCsv } from '@/lib/admin/csv';
import type { AdminAuditLogRow, PaginatedResult } from '@/lib/admin/types';
import { AdminDataTable } from './AdminDataTable';
import { Drawer } from '@/components/ui/Drawer';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { formatDateTimeDisplay } from '@/lib/utils/format';

interface AdminAuditClientProps {
  initialData: PaginatedResult<AdminAuditLogRow> & {
    availableActions: string[];
    availableAdmins: string[];
  };
  initialQuery: {
    search: string;
    action: string;
    adminUsername: string;
    page: number;
  };
}

function formatJsonPretty(val: unknown): string {
  if (val === null || val === undefined) return '— (trống)';
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

export function AdminAuditClient({
  initialData,
  initialQuery,
}: AdminAuditClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, startNavTransition] = useTransition();

  const [selectedId, setSelectedId] = useState<number | null>(null);

  const selectedLog = useMemo(
    () => initialData.items.find((r) => r.id === selectedId) ?? null,
    [initialData.items, selectedId]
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

  const columns = useMemo<ColumnDef<AdminAuditLogRow, unknown>[]>(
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
        accessorKey: 'adminUsername',
        header: 'Admin',
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-ink">
            {row.original.adminUsername}
          </span>
        ),
      },
      {
        accessorKey: 'action',
        header: 'Hành động',
        cell: ({ row }) => (
          <Badge tone="brand">
            <span className="font-mono">{row.original.action}</span>
          </Badge>
        ),
      },
      {
        accessorKey: 'target',
        header: 'Đối tượng',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-ink max-w-[200px] truncate block">
            {row.original.target || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'reason',
        header: 'Lý do',
        cell: ({ row }) => (
          <span className="text-[13px] text-ink max-w-[320px] truncate block">
            {row.original.reason || '—'}
          </span>
        ),
      },
    ],
    []
  );

  const handleExportCsv = () => {
    exportRowsToCsv({
      filename: `invocheck-audit-log-page-${initialData.page}.csv`,
      columns: [
        { header: 'ID', value: (r) => r.id },
        { header: 'Thời điểm', value: (r) => r.createdAt },
        { header: 'Admin', value: (r) => r.adminUsername },
        { header: 'Hành động', value: (r) => r.action },
        { header: 'Đối tượng', value: (r) => r.target ?? '' },
        { header: 'Lý do', value: (r) => r.reason ?? '' },
        { header: 'Giá trị cũ', value: (r) => JSON.stringify(r.before ?? null) },
        { header: 'Giá trị mới', value: (r) => JSON.stringify(r.after ?? null) },
      ],
      rows: initialData.items,
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="app-page-title">Nhật ký thay đổi (Audit Log)</h1>
        <p className="app-subtext mt-1">
          Bảng chỉ đọc (append-only) ghi lại mọi thay đổi quản trị: ai, lúc nào, giá trị cũ,
          giá trị mới và lý do. Bấm vào từng dòng để xem chi tiết diff.
        </p>
      </div>

      <AdminDataTable
        columns={columns}
        data={initialData.items}
        total={initialData.total}
        page={initialData.page}
        pageSize={initialData.pageSize}
        searchValue={initialQuery.search}
        searchPlaceholder="Tìm theo đối tượng, lý do, hành động..."
        isLoading={isNavigating}
        getRowId={(r) => String(r.id)}
        selectedRowId={selectedId ? String(selectedId) : null}
        onRowClick={(r) => setSelectedId(r.id)}
        onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
        onPageChange={(p) => updateUrlParams({ page: String(p) })}
        onExportCsv={handleExportCsv}
        filters={
          <>
            <Select
              size="sm"
              value={initialQuery.action}
              onChange={(val) => updateUrlParams({ action: val, page: '1' })}
              ariaLabel="Lọc theo hành động"
              className="w-auto min-w-[180px]"
              options={[
                { value: 'all', label: 'Mọi hành động' },
                ...initialData.availableActions.map((a) => ({ value: a, label: a })),
              ]}
            />
            <Select
              size="sm"
              value={initialQuery.adminUsername}
              onChange={(val) => updateUrlParams({ admin: val, page: '1' })}
              ariaLabel="Lọc theo admin"
              className="w-auto min-w-[145px]"
              options={[
                { value: 'all', label: 'Mọi admin' },
                ...initialData.availableAdmins.map((u) => ({ value: u, label: u })),
              ]}
            />
          </>
        }
      />

      {/* Ngăn chi tiết diff 560px / 280ms */}
      <Drawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedId(null)}
        title={selectedLog ? `Nhật ký #${selectedLog.id} · ${selectedLog.action}` : ''}
        subtitle={
          selectedLog
            ? `${selectedLog.adminUsername} · ${formatDateTimeDisplay(selectedLog.createdAt)}`
            : undefined
        }
      >
        {selectedLog && (
          <div className="space-y-4">
            <div className="rounded-[10px] border border-line bg-paper p-3.5 space-y-1.5 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-muted">Đối tượng</span>
                <span className="font-mono font-semibold text-ink">
                  {selectedLog.target || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Lý do</span>
                <span className="text-ink text-right">{selectedLog.reason || '—'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-semibold uppercase text-muted">
                Giá trị cũ (before)
              </div>
              <pre className="rounded-[10px] border border-line bg-paper p-3.5 text-[12px] font-mono overflow-x-auto text-muted whitespace-pre-wrap break-all">
                {formatJsonPretty(selectedLog.before)}
              </pre>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-semibold uppercase text-ledger">
                Giá trị mới (after)
              </div>
              <pre className="rounded-[10px] border border-ledger-border bg-ledger-soft/45 p-3.5 text-[12px] font-mono overflow-x-auto text-ink whitespace-pre-wrap break-all">
                {formatJsonPretty(selectedLog.after)}
              </pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
