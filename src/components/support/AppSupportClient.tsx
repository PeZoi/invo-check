'use client';

import React, { useState, useTransition } from 'react';
import {
  Clock,
  Loader2,
  Plus,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  createMyTicketAction,
  listMyTicketsAction,
  replyMyTicketAction,
  type TicketDetailItem,
} from '@/lib/support/actions';
import {
  PRIVACY_ACTION_LABELS,
  TICKET_CATEGORY_LABELS,
  TICKET_STATUS_LABELS,
  getTicketSlaState,
  type PrivacyAction,
  type TicketCategory,
} from '@/lib/support/constants';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { formatDateTimeDisplay } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface AppSupportClientProps {
  initialTickets: TicketDetailItem[];
  initialCategory?: TicketCategory;
  initialSubject?: string;
}

export function AppSupportClient({
  initialTickets,
  initialCategory = 'support',
  initialSubject = '',
}: AppSupportClientProps) {
  const [tickets, setTickets] = useState<TicketDetailItem[]>(initialTickets);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialTickets[0]?.id ?? null
  );
  const [showCreateForm, setShowCreateForm] = useState(
    Boolean(initialSubject) || initialTickets.length === 0
  );

  const [category, setCategory] = useState<TicketCategory>(initialCategory);
  const [privacyAction, setPrivacyAction] = useState<PrivacyAction>('access');
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState('');
  const [replyText, setReplyText] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedTicket = tickets.find((t) => t.id === selectedId) ?? null;

  const reloadTickets = async (focusId?: string) => {
    const res = await listMyTicketsAction();
    if (res.ok) {
      setTickets(res.tickets);
      if (focusId) setSelectedId(focusId);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createMyTicketAction({
        category,
        privacyAction: category === 'privacy' ? privacyAction : null,
        subject,
        body,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSubject('');
      setBody('');
      setShowCreateForm(false);
      await reloadTickets(res.ticketId);
    });
  };

  const handleReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await replyMyTicketAction({
        ticketId: selectedTicket.id,
        body: replyText,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReplyText('');
      await reloadTickets(selectedTicket.id);
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hỗ trợ & Ticket"
        description="Gửi yêu cầu hỗ trợ, thanh toán, khiếu nại hoặc dữ liệu cá nhân và theo dõi tiến độ xử lý."
        showMonthSelector={false}
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={() => setShowCreateForm((v) => !v)}
          >
            <Plus className="w-4 h-4" />
            {showCreateForm ? 'Đóng biểu mẫu' : 'Tạo ticket mới'}
          </Button>
        }
      />

      {error && (
        <div className="p-3.5 rounded-[12px] border border-stamp-border bg-stamp-soft text-[13px] text-stamp">
          {error}
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-[12px] border border-line bg-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="app-card-title">Tạo yêu cầu hỗ trợ mới</h2>
            <span className="inline-flex items-center gap-1.5 text-[12px] text-amber">
              <ShieldAlert className="w-3.5 h-3.5" />
              Không gửi mật khẩu trong ticket
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Loại yêu cầu"
              value={category}
              onChange={(val) => setCategory(val as TicketCategory)}
              options={(Object.keys(TICKET_CATEGORY_LABELS) as TicketCategory[]).map((cat) => ({
                value: cat,
                label: TICKET_CATEGORY_LABELS[cat],
              }))}
            />

            {category === 'privacy' && (
              <Select
                label="Quyền dữ liệu cá nhân"
                value={privacyAction}
                onChange={(val) => setPrivacyAction(val as PrivacyAction)}
                options={(Object.keys(PRIVACY_ACTION_LABELS) as PrivacyAction[]).map((act) => ({
                  value: act,
                  label: PRIVACY_ACTION_LABELS[act],
                }))}
              />
            )}
          </div>

          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Tiêu đề ngắn gọn..."
            className="w-full h-11 rounded-[8px] border border-line bg-surface px-3.5 text-[14px] text-ink"
            required
          />

          <textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Mô tả chi tiết vấn đề cần hỗ trợ (không gửi tệp đính kèm hay mật khẩu)..."
            className="w-full rounded-[8px] border border-line bg-surface p-3.5 text-[14px] text-ink"
            required
          />

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowCreateForm(false)}
            >
              Huỷ
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Gửi yêu cầu
            </Button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
        {/* Danh sách ticket của mình (có chấm báo trả lời mới) */}
        <div className="rounded-[12px] border border-line bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-line bg-paper text-[13px] font-semibold text-ink">
            Yêu cầu của bạn ({tickets.length})
          </div>
          {tickets.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-muted">
              Bạn chưa gửi yêu cầu hỗ trợ nào.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {tickets.map((t) => {
                const isSelected = t.id === selectedId;
                const sla = getTicketSlaState(t.dueAt, t.status);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={cn(
                        'w-full text-left px-4 py-3.5 space-y-1.5 transition-colors cursor-pointer',
                        isSelected ? 'bg-ledger-soft/55' : 'hover:bg-paper/70'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-muted">
                          {TICKET_CATEGORY_LABELS[t.category]}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {t.hasNewAdminReply && (
                            <span
                              className="w-2 h-2 rounded-full bg-ledger"
                              title="Có trả lời mới từ hỗ trợ"
                            />
                          )}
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

        {/* Chi tiết trao đổi */}
        <div className="rounded-[12px] border border-line bg-surface p-5 min-h-[340px]">
          {selectedTicket ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <h2 className="text-[18px] font-semibold text-ink">
                    {selectedTicket.subject}
                  </h2>
                  <p className="text-[12px] text-muted mt-1">
                    {TICKET_CATEGORY_LABELS[selectedTicket.category]}
                    {selectedTicket.privacyAction
                      ? ` · ${PRIVACY_ACTION_LABELS[selectedTicket.privacyAction]}`
                      : ''}{' '}
                    · Tạo lúc {formatDateTimeDisplay(selectedTicket.createdAt)}
                  </p>
                </div>
                {selectedTicket.dueAt && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 text-[12px] font-mono px-2.5 py-1 rounded-[6px] border',
                      getTicketSlaState(selectedTicket.dueAt, selectedTicket.status) === 'overdue'
                        ? 'bg-stamp-soft text-stamp border-stamp-border font-semibold'
                        : getTicketSlaState(selectedTicket.dueAt, selectedTicket.status) === 'soon'
                          ? 'bg-amber-soft text-amber border-amber-border font-semibold'
                          : 'bg-paper text-muted border-line'
                    )}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Hạn: {formatDateTimeDisplay(selectedTicket.dueAt)}
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {selectedTicket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'rounded-[10px] border p-3.5 text-[14px] space-y-1',
                      m.fromAdmin
                        ? 'border-ledger-border bg-ledger-soft/45'
                        : 'border-line bg-paper'
                    )}
                  >
                    <div className="flex items-center justify-between text-[12px]">
                      <span className={m.fromAdmin ? 'font-semibold text-ledger' : 'font-semibold text-ink'}>
                        {m.fromAdmin ? 'Đội ngũ InvoCheck' : 'Bạn'}
                      </span>
                      <span className="font-mono text-muted">
                        {formatDateTimeDisplay(m.createdAt)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-ink leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>

              {selectedTicket.status !== 'closed' && (
                <form onSubmit={handleReply} className="pt-3 border-t border-line space-y-2.5">
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Viết phản hồi bổ sung..."
                    className="w-full rounded-[8px] border border-line bg-surface p-3 text-[14px] text-ink focus:outline-none focus:border-ledger"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={isPending || !replyText.trim()}
                    >
                      <Send className="w-4 h-4" />
                      Gửi phản hồi
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-[13px] text-muted py-16">
              Chọn một ticket ở cột trái để xem nội dung trao đổi.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
