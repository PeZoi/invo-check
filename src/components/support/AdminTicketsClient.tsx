'use client';

import React, { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Clock,
  Lock,
  Send,
  ShieldCheck,
  UserCheck,
  Webhook,
} from 'lucide-react';
import {
  adminGrantFreeSlotAction,
  adminReplyTicketAction,
  adminUpdateTicketStatusAction,
  listAdminTicketsAction,
  type TicketDetailItem,
} from '@/lib/support/actions';
import { confirmPayOsWebhookAction } from '@/lib/billing/actions';
import {
  TICKET_CATEGORY_LABELS,
  TICKET_STATUS_LABELS,
  getTicketSlaState,
  type TicketCategory,
  type TicketStatus,
} from '@/lib/support/constants';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { formatDateTimeDisplay } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

export function AdminTicketsClient({
  initialTickets,
}: {
  initialTickets: TicketDetailItem[];
}) {
  const [tickets, setTickets] = useState<TicketDetailItem[]>(initialTickets);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialTickets[0]?.id ?? null
  );

  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterSla, setFilterSla] = useState<'ALL' | 'soon' | 'overdue'>('ALL');

  const [replyBody, setReplyBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);

  // Tiện ích Admin: mở suất thiết bị & đăng ký webhook payOS
  const [grantUsername, setGrantUsername] = useState('');
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (filterCategory !== 'ALL' && t.category !== filterCategory) return false;
      if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;
      if (filterSla !== 'ALL') {
        const sla = getTicketSlaState(t.dueAt, t.status);
        if (sla !== filterSla) return false;
      }
      return true;
    });
  }, [tickets, filterCategory, filterStatus, filterSla]);

  const selectedTicket = tickets.find((t) => t.id === selectedId) ?? null;

  const reload = async () => {
    const res = await listAdminTicketsAction();
    if (res.ok) setTickets(res.tickets);
  };

  const handleReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) return;
    setAdminError(null);
    setAdminNotice(null);
    startTransition(async () => {
      const res = await adminReplyTicketAction({
        ticketId: selectedTicket.id,
        body: replyBody,
        internal: isInternalNote,
      });
      if (!res.ok) {
        setAdminError(res.error);
        return;
      }
      setReplyBody('');
      await reload();
    });
  };

  const handleStatusChange = (status: TicketStatus) => {
    if (!selectedTicket) return;
    setAdminError(null);
    startTransition(async () => {
      const res = await adminUpdateTicketStatusAction({
        ticketId: selectedTicket.id,
        status,
      });
      if (!res.ok) {
        setAdminError(res.error);
        return;
      }
      await reload();
    });
  };

  const handleGrantFree = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminNotice(null);
    startTransition(async () => {
      const res = await adminGrantFreeSlotAction(grantUsername);
      if (!res.ok) {
        setAdminError(res.error);
        return;
      }
      setGrantUsername('');
      setAdminNotice(res.message);
    });
  };

  const handleConfirmWebhook = () => {
    setAdminError(null);
    setAdminNotice(null);
    startTransition(async () => {
      const res = await confirmPayOsWebhookAction();
      if (!res.ok) {
        setAdminError(res.error || 'Lỗi xác nhận webhook.');
        return;
      }
      setAdminNotice(`Đã đăng ký webhook payOS thành công: ${res.webhookUrl}`);
    });
  };

  return (
    <div className="min-h-screen bg-paper text-ink px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div>
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại ứng dụng
          </Link>
          <h1 className="app-page-title mt-1 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-ledger" />
            Quản trị Ticket &amp; Vận hành
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleGrantFree} className="flex items-center gap-1.5">
            <input
              type="text"
              value={grantUsername}
              onChange={(e) => setGrantUsername(e.target.value)}
              placeholder="Username mở suất Free..."
              className="h-9 w-48 rounded-[8px] border border-line bg-surface px-3 text-[13px] font-mono text-ink"
            />
            <Button type="submit" variant="secondary" size="sm" disabled={isPending || !grantUsername.trim()}>
              <UserCheck className="w-3.5 h-3.5" />
              Mở suất Free
            </Button>
          </form>

          <Button variant="secondary" size="sm" disabled={isPending} onClick={handleConfirmWebhook}>
            <Webhook className="w-3.5 h-3.5" />
            Đăng ký Webhook payOS
          </Button>
        </div>
      </div>

      {adminNotice && (
        <div className="p-3.5 rounded-[10px] border border-ledger-border bg-ledger-soft text-[13px] text-ledger">
          {adminNotice}
        </div>
      )}
      {adminError && (
        <div className="p-3.5 rounded-[10px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp">
          {adminError}
        </div>
      )}

      {/* Bộ lọc */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Select
          size="sm"
          value={filterCategory}
          onChange={setFilterCategory}
          ariaLabel="Lọc theo loại"
          className="w-auto min-w-[160px]"
          options={[
            { value: 'ALL', label: 'Tất cả loại' },
            ...(Object.keys(TICKET_CATEGORY_LABELS) as TicketCategory[]).map((cat) => ({
              value: cat,
              label: TICKET_CATEGORY_LABELS[cat],
            })),
          ]}
        />

        <Select
          size="sm"
          value={filterStatus}
          onChange={setFilterStatus}
          ariaLabel="Lọc theo trạng thái"
          className="w-auto min-w-[165px]"
          options={[
            { value: 'ALL', label: 'Tất cả trạng thái' },
            ...(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map((st) => ({
              value: st,
              label: TICKET_STATUS_LABELS[st],
            })),
          ]}
        />

        <Select
          size="sm"
          value={filterSla}
          onChange={(val) => setFilterSla(val as 'ALL' | 'soon' | 'overdue')}
          ariaLabel="Lọc theo hạn xử lý"
          className="w-auto min-w-[175px]"
          options={[
            { value: 'ALL', label: 'Mọi hạn xử lý' },
            { value: 'soon', label: 'Sắp quá hạn (≤ 24h)' },
            { value: 'overdue', label: 'Đã quá hạn' },
          ]}
        />

        <span className="text-[13px] text-muted ml-auto font-mono">
          {filteredTickets.length} ticket
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
        {/* Danh sách */}
        <div className="rounded-[12px] border border-line bg-surface overflow-hidden max-h-[70vh] overflow-y-auto">
          {filteredTickets.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-muted">Không có ticket nào phù hợp.</div>
          ) : (
            <ul className="divide-y divide-line">
              {filteredTickets.map((t) => {
                const sla = getTicketSlaState(t.dueAt, t.status);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={cn(
                        'w-full text-left px-4 py-3.5 space-y-1.5 cursor-pointer transition-colors',
                        t.id === selectedId ? 'bg-ledger-soft/55' : 'hover:bg-paper/70'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-muted">
                          {t.username || 'Khách công khai'} · {TICKET_CATEGORY_LABELS[t.category]}
                        </span>
                        <Badge
                          tone={
                            t.status === 'answered'
                              ? 'success'
                              : t.status === 'closed'
                                ? 'neutral'
                                : 'warning'
                          }
                        >
                          {TICKET_STATUS_LABELS[t.status]}
                        </Badge>
                      </div>
                      <div className="text-[14px] font-semibold text-ink line-clamp-1">
                        {t.subject}
                      </div>
                      {t.dueAt && (
                        <div
                          className={cn(
                            'text-[11px] font-mono',
                            sla === 'overdue'
                              ? 'text-stamp font-semibold'
                              : sla === 'soon'
                                ? 'text-amber font-semibold'
                                : 'text-muted'
                          )}
                        >
                          Hạn: {formatDateTimeDisplay(t.dueAt)}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Chi tiết */}
        <div className="rounded-[12px] border border-line bg-surface p-5 space-y-4">
          {selectedTicket ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <h2 className="text-[18px] font-semibold text-ink">
                    {selectedTicket.subject}
                  </h2>
                  <p className="text-[12px] text-muted mt-1">
                    Người gửi:{' '}
                    <strong className="font-mono text-ink">
                      {selectedTicket.username || 'Khách (/support)'}
                    </strong>{' '}
                    · {TICKET_CATEGORY_LABELS[selectedTicket.category]} ·{' '}
                    {formatDateTimeDisplay(selectedTicket.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedTicket.dueAt && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-[12px] font-mono px-2.5 py-1 rounded-[6px] border',
                        getTicketSlaState(selectedTicket.dueAt, selectedTicket.status) === 'overdue'
                          ? 'bg-stamp-soft text-stamp border-stamp-border font-semibold'
                          : getTicketSlaState(selectedTicket.dueAt, selectedTicket.status) === 'soon'
                            ? 'bg-amber-soft text-amber border-amber-border font-semibold'
                            : 'bg-paper text-muted border-line'
                      )}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {formatDateTimeDisplay(selectedTicket.dueAt)}
                    </span>
                  )}

                  <Select
                    size="sm"
                    value={selectedTicket.status}
                    onChange={(val) => handleStatusChange(val as TicketStatus)}
                    ariaLabel="Đổi trạng thái ticket"
                    align="right"
                    className="w-auto min-w-[148px]"
                    options={(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map((st) => ({
                      value: st,
                      label: TICKET_STATUS_LABELS[st],
                    }))}
                  />
                </div>
              </div>

              <div className="space-y-3 max-h-[42vh] overflow-y-auto pr-1">
                {selectedTicket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'rounded-[10px] border p-3.5 text-[14px] space-y-1',
                      m.internal
                        ? 'border-amber-border bg-amber-soft/60'
                        : m.fromAdmin
                          ? 'border-ledger-border bg-ledger-soft/45'
                          : 'border-line bg-paper'
                    )}
                  >
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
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

              <form onSubmit={handleReply} className="pt-3 border-t border-line space-y-3">
                <textarea
                  rows={3}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder={
                    isInternalNote
                      ? 'Viết ghi chú nội bộ (chỉ admin thấy)...'
                      : 'Viết câu trả lời gửi tới người dùng...'
                  }
                  className="w-full rounded-[8px] border border-line bg-surface p-3 text-[14px] text-ink"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-[13px] font-medium text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="w-4 h-4 accent-amber"
                    />
                    Lưu dạng ghi chú nội bộ (khách không bao giờ thấy)
                  </label>
                  <Button type="submit" variant="primary" size="md" disabled={isPending || !replyBody.trim()}>
                    <Send className="w-4 h-4" />
                    {isInternalNote ? 'Lưu ghi chú nội bộ' : 'Gửi trả lời'}
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="py-16 text-center text-[13px] text-muted">
              Chọn một ticket bên trái để xử lý.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
