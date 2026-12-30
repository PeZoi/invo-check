'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { Clock, Lock, Send } from 'lucide-react';
import {
  adminReplyTicketAction,
  adminUpdateTicketStatusAction,
  type TicketDetailItem,
} from '@/lib/support/actions';
import {
  TICKET_CATEGORY_LABELS,
  TICKET_STATUS_LABELS,
  getTicketSlaState,
  type TicketCategory,
  type TicketStatus,
} from '@/lib/support/constants';
import { exportRowsToCsv } from '@/lib/admin/csv';
import type { PaginatedResult } from '@/lib/admin/types';
import { AdminDataTable } from './AdminDataTable';
import { AppliedStamp } from './AppliedStamp';
import { Drawer } from '@/components/ui/Drawer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { formatDateTimeDisplay } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface AdminTicketsTableClientProps {
  initialData: PaginatedResult<TicketDetailItem>;
  initialQuery: {
    search: string;
    category: string;
    status: string;
    sla: string;
    page: number;
  };
}

export function AdminTicketsTableClient({
  initialData,
  initialQuery,
}: AdminTicketsTableClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, startNavTransition] = useTransition();

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const selectedTicket = useMemo(
    () => initialData.items.find((t) => t.id === selectedTicketId) ?? null,
    [initialData.items, selectedTicketId]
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

  const columns = useMemo<ColumnDef<TicketDetailItem, unknown>[]>(
    () => [
      {
        accessorKey: 'subject',
        header: 'Tiêu đề',
        cell: ({ row }) => (
          <span className="font-semibold text-ink max-w-[320px] truncate block">
            {row.original.subject}
          </span>
        ),
      },
      {
        accessorKey: 'username',
        header: 'Người gửi',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-ink">
            {row.original.username || 'Khách (/support)'}
          </span>
        ),
      },
      {
        accessorKey: 'category',
        header: 'Loại',
        cell: ({ row }) => (
          <span className="text-[12px] text-muted">
            {TICKET_CATEGORY_LABELS[row.original.category]}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const st = row.original.status;
          const tone =
            st === 'answered'
              ? 'success'
              : st === 'closed'
                ? 'neutral'
                : 'warning';
          return <Badge tone={tone}>{TICKET_STATUS_LABELS[st]}</Badge>;
        },
      },
      {
        accessorKey: 'dueAt',
        header: 'Hạn SLA',
        cell: ({ row }) => {
          const t = row.original;
          if (!t.dueAt) return <span className="text-muted">—</span>;
          const sla = getTicketSlaState(t.dueAt, t.status);
          return (
            <span
              className={cn(
                'font-mono text-[12px]',
                sla === 'overdue'
                  ? 'text-stamp font-semibold'
                  : sla === 'soon'
                    ? 'text-amber font-semibold'
                    : 'text-muted'
              )}
            >
              {formatDateTimeDisplay(t.dueAt)}
            </span>
          );
        },
      },
      {
        accessorKey: 'createdAt',
        header: 'Tạo lúc',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-muted">
            {formatDateTimeDisplay(row.original.createdAt)}
          </span>
        ),
      },
    ],
    []
  );

  const handleExportCsv = () => {
    exportRowsToCsv({
      filename: `invocheck-tickets-page-${initialData.page}.csv`,
      columns: [
        { header: 'ID', value: (r) => r.id },
        { header: 'Tiêu đề', value: (r) => r.subject },
        { header: 'Người gửi', value: (r) => r.username ?? 'Khách' },
        { header: 'Loại', value: (r) => TICKET_CATEGORY_LABELS[r.category] },
        { header: 'Trạng thái', value: (r) => TICKET_STATUS_LABELS[r.status] },
        { header: 'Hạn SLA', value: (r) => r.dueAt ?? '' },
        { header: 'Tạo lúc', value: (r) => r.createdAt },
      ],
      rows: initialData.items,
    });
  };

  const handleStatusChange = async (nextStatus: TicketStatus) => {
    if (!selectedTicket) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await adminUpdateTicketStatusAction({
        ticketId: selectedTicket.id,
        status: nextStatus,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await adminReplyTicketAction({
        ticketId: selectedTicket.id,
        body: replyBody,
        internal: isInternalNote,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setReplyBody('');
      setStampKey((k) => k + 1);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <AppliedStamp stampKey={stampKey} onDone={() => setStampKey(0)} />

      <div>
        <h1 className="app-page-title">Ticket hỗ trợ &amp; khiếu nại</h1>
        <p className="app-subtext mt-1">
          Theo dõi hạn SLA theo loại yêu cầu, trả lời người dùng, lưu ghi chú nội bộ và đổi
          trạng thái. Mọi phản hồi đều ghi vào nhật ký hệ thống.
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
        searchPlaceholder="Tìm tiêu đề, username, mã ticket..."
        isLoading={isNavigating}
        getRowId={(r) => r.id}
        selectedRowId={selectedTicketId}
        onRowClick={(r) => {
          setSelectedTicketId(r.id);
          setReplyBody('');
          setIsInternalNote(false);
        }}
        onSearchChange={(q) => updateUrlParams({ q, page: '1' })}
        onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
        onExportCsv={handleExportCsv}
        filters={
          <>
            <Select
              size="sm"
              value={initialQuery.category}
              onChange={(val) => updateUrlParams({ category: val, page: '1' })}
              ariaLabel="Lọc theo loại ticket"
              className="w-auto min-w-[155px]"
              options={[
                { value: 'all', label: 'Mọi loại' },
                ...(Object.keys(TICKET_CATEGORY_LABELS) as TicketCategory[]).map(
                  (c) => ({ value: c, label: TICKET_CATEGORY_LABELS[c] })
                ),
              ]}
            />
            <Select
              size="sm"
              value={initialQuery.status}
              onChange={(val) => updateUrlParams({ status: val, page: '1' })}
              ariaLabel="Lọc theo trạng thái"
              className="w-auto min-w-[145px]"
              options={[
                { value: 'all', label: 'Mọi trạng thái' },
                ...(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map((s) => ({
                  value: s,
                  label: TICKET_STATUS_LABELS[s],
                })),
              ]}
            />
            <Select
              size="sm"
              value={initialQuery.sla}
              onChange={(val) => updateUrlParams({ sla: val, page: '1' })}
              ariaLabel="Lọc theo hạn xử lý"
              className="w-auto min-w-[175px]"
              options={[
                { value: 'all', label: 'Mọi hạn SLA' },
                { value: 'due_or_overdue', label: 'Sắp / Đã quá hạn' },
                { value: 'soon', label: 'Sắp quá hạn (≤ 24h)' },
                { value: 'overdue', label: 'Đã quá hạn' },
              ]}
            />
          </>
        }
      />

      {/* Ngăn chi tiết ticket 560px / 280ms */}
      <Drawer
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicketId(null)}
        title={selectedTicket ? selectedTicket.subject : ''}
        subtitle={
          selectedTicket
            ? `${selectedTicket.username || 'Khách (/support)'} · ${
                TICKET_CATEGORY_LABELS[selectedTicket.category]
              }`
            : undefined
        }
      >
        {selectedTicket && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
              {selectedTicket.dueAt ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 text-[12px] font-mono px-2.5 py-1 rounded-[6px] border',
                    getTicketSlaState(selectedTicket.dueAt, selectedTicket.status) ===
                      'overdue'
                      ? 'bg-stamp-soft text-stamp border-stamp-border font-semibold'
                      : getTicketSlaState(selectedTicket.dueAt, selectedTicket.status) ===
                          'soon'
                        ? 'bg-amber-soft text-amber border-amber-border font-semibold'
                        : 'bg-paper text-muted border-line'
                  )}
                >
                  <Clock className="w-3.5 h-3.5" />
                  Hạn: {formatDateTimeDisplay(selectedTicket.dueAt)}
                </span>
              ) : (
                <span className="text-[12px] text-muted">Không có hạn SLA</span>
              )}

              <Select
                size="sm"
                value={selectedTicket.status}
                onChange={(val) => void handleStatusChange(val as TicketStatus)}
                ariaLabel="Đổi trạng thái ticket"
                align="right"
                className="w-auto min-w-[148px]"
                options={(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map(
                  (st) => ({
                    value: st,
                    label: TICKET_STATUS_LABELS[st],
                  })
                )}
              />
            </div>

            {/* Lịch sử tin nhắn */}
            <div className="space-y-3">
              {selectedTicket.messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    'rounded-[10px] border p-3.5 text-[13px] space-y-1',
                    m.internal
                      ? 'border-amber-border bg-amber-soft/60'
                      : m.fromAdmin
                        ? 'border-ledger-border bg-ledger-soft/45'
                        : 'border-line bg-paper'
                  )}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {m.internal && <Lock className="w-3 h-3 text-amber" />}
                      {m.internal
                        ? 'Ghi chú nội bộ (khách không thấy)'
                        : m.fromAdmin
                          ? 'Admin trả lời'
                          : 'Người dùng'}
                    </span>
                    <span className="font-mono text-muted">
                      {formatDateTimeDisplay(m.createdAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-ink leading-relaxed">{m.body}</p>
                </div>
              ))}
            </div>

            {/* Form trả lời / ghi chú nội bộ */}
            <form onSubmit={handleReply} className="pt-3 border-t border-line space-y-3">
              <textarea
                rows={4}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={
                  isInternalNote
                    ? 'Viết ghi chú nội bộ (chỉ admin thấy)...'
                    : 'Viết câu trả lời gửi tới người dùng...'
                }
                className="w-full rounded-[8px] border border-line-strong bg-surface p-3 text-[13px] text-ink focus:border-ledger focus:outline-none"
              />
              <label className="inline-flex items-center gap-2 text-[13px] text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInternalNote}
                  onChange={(e) => setIsInternalNote(e.target.checked)}
                  className="w-4 h-4 accent-amber"
                />
                Lưu dạng ghi chú nội bộ (khách không bao giờ thấy)
              </label>
              <div>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={busy || replyBody.trim().length < 2}
                >
                  <Send className="w-4 h-4" />
                  {isInternalNote ? 'Lưu ghi chú nội bộ' : 'Gửi trả lời'}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Drawer>
    </div>
  );
}
