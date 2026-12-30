'use client';

import React, { useState, useTransition } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LifeBuoy,
  Loader2,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  createPublicTicketAction,
  lookupPublicTicketAction,
  replyPublicTicketAction,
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
import { TurnstileWidget } from '@/components/auth/TurnstileWidget';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { formatDateTimeDisplay } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface PublicSupportClientProps {
  initialCategory?: TicketCategory;
  initialSubject?: string;
}

export function PublicSupportClient({
  initialCategory = 'support',
  initialSubject = '',
}: PublicSupportClientProps) {
  const [tab, setTab] = useState<'create' | 'lookup'>('create');
  const [isPending, startTransition] = useTransition();

  // Form gửi yêu cầu
  const [category, setCategory] = useState<TicketCategory>(initialCategory);
  const [privacyAction, setPrivacyAction] = useState<PrivacyAction>('access');
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const [createdResult, setCreatedResult] = useState<{
    lookupCode: string;
    dueAt: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Form tra cứu & trao đổi
  const [lookupInput, setLookupInput] = useState('');
  const [activeTicket, setActiveTicket] = useState<TicketDetailItem | null>(null);
  const [replyText, setReplyText] = useState('');

  const [error, setError] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createPublicTicketAction({
        category,
        privacyAction: category === 'privacy' ? privacyAction : null,
        subject,
        body,
        turnstileToken,
      });
      setTurnstileReset((n) => n + 1);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCreatedResult({ lookupCode: res.lookupCode, dueAt: res.dueAt });
      setLookupInput(res.lookupCode);
      setSubject('');
      setBody('');
    });
  };

  const handleLookup = (e?: React.FormEvent, overrideCode?: string) => {
    e?.preventDefault();
    setError(null);
    const code = (overrideCode ?? lookupInput).trim();
    startTransition(async () => {
      const res = await lookupPublicTicketAction(code);
      if (!res.ok) {
        setActiveTicket(null);
        setError(res.error);
        return;
      }
      setActiveTicket(res.ticket);
    });
  };

  const handleReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await replyPublicTicketAction({
        lookupCode: lookupInput,
        body: replyText,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setActiveTicket(res.ticket);
      setReplyText('');
    });
  };

  const handleCopyCode = async () => {
    if (!createdResult) return;
    try {
      await navigator.clipboard.writeText(createdResult.lookupCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const sla = activeTicket ? getTicketSlaState(activeTicket.dueAt, activeTicket.status) : 'normal';

  return (
    <div className="max-w-3xl mx-auto pt-28 sm:pt-32 pb-20 px-5 space-y-8">
      <div className="space-y-2.5">
        <p className="landing-eyebrow text-ledger">TRUNG TÂM HỖ TRỢ</p>
        <h1 className="landing-h2 text-ink">Gửi yêu cầu &amp; Tra cứu phản hồi</h1>
        <p className="text-[15px] text-muted leading-relaxed">
          Dành cho người quên mật khẩu, chưa có tài khoản, báo lỗi bảo mật, khiếu nại hoặc
          gửi yêu cầu về dữ liệu cá nhân. Mọi liên hệ được lưu có mã tra cứu riêng.
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex p-1 rounded-[10px] border border-line bg-surface">
        <button
          type="button"
          onClick={() => {
            setTab('create');
            setError(null);
          }}
          className={cn(
            'h-10 px-4 rounded-[8px] text-[14px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer',
            tab === 'create' ? 'bg-ink text-[#FFFDF8]' : 'text-muted hover:text-ink'
          )}
        >
          <LifeBuoy className="w-4 h-4" />
          Gửi yêu cầu mới
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('lookup');
            setError(null);
          }}
          className={cn(
            'h-10 px-4 rounded-[8px] text-[14px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer',
            tab === 'lookup' ? 'bg-ink text-[#FFFDF8]' : 'text-muted hover:text-ink'
          )}
        >
          <Search className="w-4 h-4" />
          Tra cứu bằng mã
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[12px] border border-stamp-border bg-stamp-soft px-4 py-3 flex items-start gap-2.5 text-[13px] text-stamp"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'create' ? (
        createdResult ? (
          <div className="rounded-[12px] border border-ledger-border bg-surface p-6 space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-ledger shrink-0 mt-0.5" />
              <div>
                <h2 className="text-[19px] font-semibold text-ink">
                  Đã tiếp nhận yêu cầu của bạn
                </h2>
                <p className="text-[14px] text-muted mt-1">
                  Hãy lưu lại mã tra cứu bên dưới để xem câu trả lời của đội ngũ hỗ trợ.
                  Mã chỉ hiển thị một lần.
                </p>
              </div>
            </div>

            <div className="rounded-[10px] border border-dashed border-ledger bg-paper p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[12px] text-muted">Mã tra cứu của bạn</div>
                <div className="font-mono text-[24px] font-bold tracking-[0.14em] text-ink mt-0.5">
                  {createdResult.lookupCode}
                </div>
              </div>
              <Button variant="secondary" size="md" onClick={() => void handleCopyCode()}>
                {copiedCode ? <Check className="w-4 h-4 text-ledger" /> : <Copy className="w-4 h-4" />}
                {copiedCode ? 'Đã sao chép' : 'Sao chép mã'}
              </Button>
            </div>

            <div className="text-[13px] text-muted">
              Hạn xử lý dự kiến:{' '}
              <strong className="font-mono text-ink">
                {formatDateTimeDisplay(createdResult.dueAt)}
              </strong>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  setTab('lookup');
                  handleLookup(undefined, createdResult.lookupCode);
                }}
              >
                Xem trạng thái yêu cầu
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => setCreatedResult(null)}
              >
                Gửi yêu cầu khác
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleCreate}
            className="rounded-[12px] border border-line bg-surface p-6 space-y-4 shadow-[0_1px_2px_rgb(20_33_28/0.04)]"
          >
            <div className="rounded-[8px] border border-amber-border bg-amber-soft/60 px-3.5 py-2.5 flex items-start gap-2 text-[12px] text-ink">
              <ShieldAlert className="w-4 h-4 text-amber shrink-0 mt-0.5" />
              <span>
                Không gửi mật khẩu hoặc tệp đính kèm trong nội dung yêu cầu.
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
                  label="Hành động dữ liệu cá nhân"
                  value={privacyAction}
                  onChange={(val) => setPrivacyAction(val as PrivacyAction)}
                  options={(Object.keys(PRIVACY_ACTION_LABELS) as PrivacyAction[]).map((act) => ({
                    value: act,
                    label: PRIVACY_ACTION_LABELS[act],
                  }))}
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-ink" htmlFor="pub-subj">
                Tiêu đề *
              </label>
              <input
                id="pub-subj"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="VD: Quên mật khẩu tài khoản nguyen.an / Hỗ trợ đơn IC100001"
                className="w-full h-11 rounded-[8px] border border-line bg-surface px-3.5 text-[14px] text-ink focus:outline-none focus:border-ledger"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-ink" htmlFor="pub-body">
                Nội dung chi tiết *
              </label>
              <textarea
                id="pub-body"
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Mô tả rõ vấn đề, username tài khoản hoặc mã đơn hàng (không ghi mật khẩu)..."
                className="w-full rounded-[8px] border border-line bg-surface p-3.5 text-[14px] text-ink focus:outline-none focus:border-ledger"
                required
              />
            </div>

            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetSignal={turnstileReset}
            />

            <Button type="submit" variant="primary" size="md" disabled={isPending}>
              {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {isPending ? 'Đang gửi...' : 'Gửi yêu cầu hỗ trợ'}
            </Button>
          </form>
        )
      ) : (
        <div className="space-y-5">
          <form
            onSubmit={handleLookup}
            className="rounded-[12px] border border-line bg-surface p-5 flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[220px] space-y-1.5">
              <label htmlFor="lookup-code" className="block text-[13px] font-medium text-ink">
                Nhập mã tra cứu
              </label>
              <input
                id="lookup-code"
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
                placeholder="TK-XXXX-XXXX"
                className="w-full h-11 rounded-[8px] border border-line bg-surface px-3.5 font-mono text-[15px] tracking-[0.12em] uppercase text-ink focus:outline-none focus:border-ledger"
              />
            </div>
            <Button type="submit" variant="primary" size="md" disabled={isPending}>
              {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Tra cứu
            </Button>
          </form>

          {activeTicket && (
            <div className="rounded-[12px] border border-line bg-surface p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">
                      {TICKET_CATEGORY_LABELS[activeTicket.category]}
                    </Badge>
                    <Badge
                      tone={
                        activeTicket.status === 'answered'
                          ? 'success'
                          : activeTicket.status === 'closed'
                            ? 'neutral'
                            : 'warning'
                      }
                    >
                      {TICKET_STATUS_LABELS[activeTicket.status]}
                    </Badge>
                  </div>
                  <h2 className="text-[18px] font-semibold text-ink mt-2">
                    {activeTicket.subject}
                  </h2>
                </div>
                {activeTicket.dueAt && (
                  <div
                    className={cn(
                      'inline-flex items-center gap-1.5 text-[12px] font-mono px-2.5 py-1 rounded-[6px] border',
                      sla === 'overdue'
                        ? 'bg-stamp-soft text-stamp border-stamp-border font-semibold'
                        : sla === 'soon'
                          ? 'bg-amber-soft text-amber border-amber-border font-semibold'
                          : 'bg-paper text-muted border-line'
                    )}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Hạn: {formatDateTimeDisplay(activeTicket.dueAt)}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {activeTicket.messages.map((m) => (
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
                        {m.fromAdmin ? 'Hỗ trợ InvoCheck' : 'Bạn'}
                      </span>
                      <span className="font-mono text-muted">
                        {formatDateTimeDisplay(m.createdAt)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-ink leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>

              {activeTicket.status !== 'closed' && (
                <form onSubmit={handleReply} className="pt-3 border-t border-line space-y-3">
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Nhập tin nhắn bổ sung (không gửi mật khẩu)..."
                    className="w-full rounded-[8px] border border-line bg-surface p-3 text-[14px] text-ink focus:outline-none focus:border-ledger"
                  />
                  <Button type="submit" variant="primary" size="md" disabled={isPending || !replyText.trim()}>
                    <Send className="w-4 h-4" />
                    Gửi phản hồi
                  </Button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
