'use server';

import crypto from 'node:crypto';
import { z } from 'zod';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import { sha256Hex } from '@/lib/auth/crypto';
import { consumeRateLimit, getClientIp, getClientIpHash } from '@/lib/auth/rate-limit';
import { verifyTurnstileToken } from '@/lib/auth/turnstile';
import {
  computeTicketDueAt,
  type PrivacyAction,
  type TicketCategory,
  type TicketStatus,
} from './constants';

const categorySchema = z.enum(['support', 'payment', 'complaint', 'privacy', 'security']);
const privacyActionSchema = z.enum(['access', 'edit', 'export', 'delete', 'withdraw']);
const statusSchema = z.enum(['new', 'received', 'processing', 'answered', 'closed']);

const createTicketSchema = z.object({
  category: categorySchema,
  privacyAction: privacyActionSchema.optional().nullable(),
  subject: z.string().trim().min(4, 'Tiêu đề cần tối thiểu 4 ký tự.').max(160),
  body: z.string().trim().min(10, 'Nội dung cần tối thiểu 10 ký tự.').max(4000),
  turnstileToken: z.string().optional().default(''),
});

const replyBodySchema = z
  .string()
  .trim()
  .min(2, 'Nội dung trả lời quá ngắn.')
  .max(4000);

export interface TicketMessageItem {
  id: string;
  fromAdmin: boolean;
  internal: boolean;
  body: string;
  createdAt: string;
}

export interface TicketDetailItem {
  id: string;
  userId: string | null;
  username?: string | null;
  category: TicketCategory;
  privacyAction: PrivacyAction | null;
  subject: string;
  status: TicketStatus;
  acknowledgedAt: string | null;
  dueAt: string | null;
  createdAt: string;
  hasNewAdminReply: boolean;
  messages: TicketMessageItem[];
}

interface RawTicketJson {
  id: string;
  user_id: string | null;
  username?: string | null;
  category: string;
  privacy_action: string | null;
  subject: string;
  status: string;
  acknowledged_at: string | null;
  due_at: string | null;
  created_at: string;
  messages?: Array<{
    id: string;
    from_admin: boolean;
    internal: boolean;
    body: string;
    created_at: string;
  }>;
}

function mapRawTicketJson(raw: RawTicketJson, forAdmin = false): TicketDetailItem {
  const messages: TicketMessageItem[] = (raw.messages ?? []).map((m) => ({
    id: m.id,
    fromAdmin: Boolean(m.from_admin),
    internal: forAdmin ? Boolean(m.internal) : false,
    body: m.body,
    createdAt: m.created_at,
  }));

  return {
    id: raw.id,
    userId: raw.user_id,
    username: raw.username ?? null,
    category: raw.category as TicketCategory,
    privacyAction: (raw.privacy_action as PrivacyAction | null) ?? null,
    subject: raw.subject,
    status: raw.status as TicketStatus,
    acknowledgedAt: raw.acknowledged_at,
    dueAt: raw.due_at,
    createdAt: raw.created_at,
    hasNewAdminReply: forAdmin
      ? false
      : raw.status === 'answered' ||
        (messages.length > 0 && messages[messages.length - 1].fromAdmin),
    messages,
  };
}

function generateLookupCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `TK-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function normalizeLookupCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// ============================================================================
// 1. Tạo ticket công khai (/support) — có Turnstile + rate limit + mã tra cứu
// ============================================================================

export async function createPublicTicketAction(input: {
  category: TicketCategory;
  privacyAction?: PrivacyAction | null;
  subject: string;
  body: string;
  turnstileToken?: string;
}): Promise<{ ok: true; lookupCode: string; dueAt: string } | { ok: false; error: string }> {
  const parsed = createTicketSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      error: Object.values(flat.fieldErrors).flat()[0] || 'Thông tin yêu cầu chưa hợp lệ.',
    };
  }

  const [clientIp, ipHash] = await Promise.all([getClientIp(), getClientIpHash()]);
  const rate = await consumeRateLimit(`ticket:public:${ipHash}`, 10, 3600);
  if (!rate.allowed) {
    return {
      ok: false,
      error: 'Bạn đã gửi quá nhiều yêu cầu trong giờ qua. Vui lòng thử lại sau.',
    };
  }

  const turnstile = await verifyTurnstileToken(parsed.data.turnstileToken, clientIp);
  if (!turnstile.ok) {
    return { ok: false, error: turnstile.errorMessage || 'Xác minh bảo mật thất bại.' };
  }

  const lookupCode = generateLookupCode();
  const lookupHash = sha256Hex(`ticket:${normalizeLookupCode(lookupCode)}`);
  const privacyAction =
    parsed.data.category === 'privacy' ? parsed.data.privacyAction ?? 'access' : null;
  const dueAt = computeTicketDueAt(parsed.data.category, privacyAction);

  const supabase = await createSupabaseServerClient();
  const { data: ticketId, error } = await supabase.rpc('create_public_ticket', {
    p_lookup_hash: lookupHash,
    p_category: parsed.data.category,
    p_privacy_action: privacyAction ?? '',
    p_subject: parsed.data.subject,
    p_body: parsed.data.body,
    p_due_at: dueAt,
  });

  if (error || !ticketId) {
    return { ok: false, error: 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại.' };
  }

  return { ok: true, lookupCode, dueAt };
}

// ============================================================================
// 2. Tra cứu & trao đổi ticket công khai bằng mã tra cứu (/support)
// ============================================================================

export async function lookupPublicTicketAction(
  rawCode: string
): Promise<{ ok: true; ticket: TicketDetailItem } | { ok: false; error: string }> {
  const ipHash = await getClientIpHash();
  const rate = await consumeRateLimit(`ticket:lookup:${ipHash}`, 30, 900);
  if (!rate.allowed) {
    return { ok: false, error: 'Tra cứu quá nhiều lần. Vui lòng đợi ít phút.' };
  }

  const normalized = normalizeLookupCode(rawCode);
  if (normalized.length < 8) {
    return { ok: false, error: 'Mã tra cứu không đúng định dạng (ví dụ: TK-XXXX-XXXX).' };
  }

  const lookupHash = sha256Hex(`ticket:${normalized}`);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('lookup_public_ticket', {
    p_lookup_hash: lookupHash,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'Không tìm thấy yêu cầu với mã tra cứu này.' };
  }

  return {
    ok: true,
    ticket: mapRawTicketJson(data as unknown as RawTicketJson, false),
  };
}

export async function replyPublicTicketAction(input: {
  lookupCode: string;
  body: string;
}): Promise<{ ok: true; ticket: TicketDetailItem } | { ok: false; error: string }> {
  const parsedBody = replyBodySchema.safeParse(input.body);
  if (!parsedBody.success) {
    return { ok: false, error: 'Nội dung phản hồi cần ít nhất 2 ký tự.' };
  }

  const normalized = normalizeLookupCode(input.lookupCode);
  const lookupHash = sha256Hex(`ticket:${normalized}`);
  const supabase = await createSupabaseServerClient();

  const { data: status, error } = await supabase.rpc('reply_public_ticket', {
    p_lookup_hash: lookupHash,
    p_body: parsedBody.data,
  });

  if (error || status === 'not_found') {
    return { ok: false, error: 'Không tìm thấy yêu cầu với mã tra cứu này.' };
  }
  if (status === 'closed') {
    return { ok: false, error: 'Yêu cầu này đã đóng. Hãy tạo yêu cầu mới nếu cần hỗ trợ thêm.' };
  }

  return lookupPublicTicketAction(input.lookupCode);
}

// ============================================================================
// 3. Ticket của người dùng đang đăng nhập (/app/support)
// ============================================================================

export async function listMyTicketsAction(): Promise<
  { ok: true; tickets: TicketDetailItem[] } | { ok: false; error: string }
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data: tickets, error } = await supabase
    .from('tickets')
    .select('*')
    .eq('user_id', claims.userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return { ok: false, error: 'Không thể tải danh sách yêu cầu hỗ trợ.' };
  }

  const ticketIds = (tickets ?? []).map((t) => t.id);
  const msgMap = new Map<string, TicketMessageItem[]>();

  if (ticketIds.length > 0) {
    const { data: msgs } = await supabase
      .from('ticket_messages')
      .select('id, ticket_id, from_admin, internal, body, created_at')
      .in('ticket_id', ticketIds)
      .eq('internal', false)
      .order('created_at', { ascending: true });

    for (const m of msgs ?? []) {
      const arr = msgMap.get(m.ticket_id) ?? [];
      arr.push({
        id: m.id,
        fromAdmin: m.from_admin,
        internal: false,
        body: m.body,
        createdAt: m.created_at,
      });
      msgMap.set(m.ticket_id, arr);
    }
  }

  return {
    ok: true,
    tickets: (tickets ?? []).map((t) => {
      const messages = msgMap.get(t.id) ?? [];
      return {
        id: t.id,
        userId: t.user_id,
        category: t.category as TicketCategory,
        privacyAction: (t.privacy_action as PrivacyAction | null) ?? null,
        subject: t.subject,
        status: t.status as TicketStatus,
        acknowledgedAt: t.acknowledged_at,
        dueAt: t.due_at,
        createdAt: t.created_at,
        hasNewAdminReply:
          t.status === 'answered' ||
          (messages.length > 0 && messages[messages.length - 1].fromAdmin),
        messages,
      };
    }),
  };
}

export async function createMyTicketAction(input: {
  category: TicketCategory;
  privacyAction?: PrivacyAction | null;
  subject: string;
  body: string;
}): Promise<{ ok: true; ticketId: string } | { ok: false; error: string }> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Vui lòng đăng nhập để tạo yêu cầu.' };
  }

  const parsed = createTicketSchema.safeParse({ ...input, turnstileToken: '' });
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      error: Object.values(flat.fieldErrors).flat()[0] || 'Thông tin yêu cầu chưa hợp lệ.',
    };
  }

  const rate = await consumeRateLimit(`ticket:user:${claims.userId}`, 15, 3600);
  if (!rate.allowed) {
    return { ok: false, error: 'Bạn gửi quá nhiều yêu cầu trong giờ qua.' };
  }

  const privacyAction =
    parsed.data.category === 'privacy' ? parsed.data.privacyAction ?? 'access' : null;
  const dueAt = computeTicketDueAt(parsed.data.category, privacyAction);

  const supabase = await createSupabaseServerClient();
  const { data: ticketId, error } = await supabase.rpc('create_my_ticket', {
    p_category: parsed.data.category,
    p_privacy_action: privacyAction ?? '',
    p_subject: parsed.data.subject,
    p_body: parsed.data.body,
    p_due_at: dueAt,
  });

  if (error || !ticketId) {
    return { ok: false, error: 'Không thể tạo ticket lúc này.' };
  }

  return { ok: true, ticketId };
}

export async function replyMyTicketAction(input: {
  ticketId: string;
  body: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' };
  }

  const parsedBody = replyBodySchema.safeParse(input.body);
  if (!parsedBody.success || !z.uuid().safeParse(input.ticketId).success) {
    return { ok: false, error: 'Nội dung trả lời không hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data: status, error } = await supabase.rpc('reply_my_ticket', {
    p_ticket_id: input.ticketId,
    p_body: parsedBody.data,
  });

  if (error || status === 'not_found') {
    return { ok: false, error: 'Không tìm thấy yêu cầu hỗ trợ.' };
  }
  if (status === 'closed') {
    return { ok: false, error: 'Yêu cầu đã đóng.' };
  }

  return { ok: true };
}

// ============================================================================
// 4. Quản trị Ticket (/admin/tickets) — chỉ is_admin = true (kiểm tra trong DB)
// ============================================================================

export async function listAdminTicketsAction(): Promise<
  { ok: true; tickets: TicketDetailItem[] } | { ok: false; error: string }
> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) return { ok: false, error: 'Chưa đăng nhập.' };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('admin_list_tickets');

  if (error) {
    if (error.message?.includes('FORBIDDEN')) {
      return { ok: false, error: 'Tài khoản không có quyền quản trị.' };
    }
    return { ok: false, error: 'Không thể tải danh sách ticket quản trị.' };
  }

  const list = Array.isArray(data) ? (data as unknown as RawTicketJson[]) : [];
  return {
    ok: true,
    tickets: list.map((t) => mapRawTicketJson(t, true)),
  };
}

export async function adminReplyTicketAction(input: {
  ticketId: string;
  body: string;
  internal: boolean;
  nextStatus?: TicketStatus;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) return { ok: false, error: 'Chưa đăng nhập.' };

  const parsedBody = replyBodySchema.safeParse(input.body);
  if (!parsedBody.success || !z.uuid().safeParse(input.ticketId).success) {
    return { ok: false, error: 'Nội dung trả lời không hợp lệ.' };
  }

  const nextStatus =
    input.nextStatus && statusSchema.safeParse(input.nextStatus).success
      ? input.nextStatus
      : undefined;

  const supabase = await createSupabaseServerClient();
  const { data: ok, error } = await supabase.rpc('admin_reply_ticket', {
    p_ticket_id: input.ticketId,
    p_body: parsedBody.data,
    p_internal: Boolean(input.internal),
    p_next_status: nextStatus,
  });

  if (error) {
    if (error.message?.includes('FORBIDDEN')) {
      return { ok: false, error: 'Tài khoản không có quyền quản trị.' };
    }
    return { ok: false, error: 'Không thể gửi phản hồi lúc này.' };
  }
  if (!ok) {
    return { ok: false, error: 'Không tìm thấy ticket.' };
  }

  return { ok: true };
}

export async function adminUpdateTicketStatusAction(input: {
  ticketId: string;
  status: TicketStatus;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) return { ok: false, error: 'Chưa đăng nhập.' };

  if (!z.uuid().safeParse(input.ticketId).success || !statusSchema.safeParse(input.status).success) {
    return { ok: false, error: 'Tham số không hợp lệ.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data: ok, error } = await supabase.rpc('admin_update_ticket_status', {
    p_ticket_id: input.ticketId,
    p_status: input.status,
  });

  if (error) {
    if (error.message?.includes('FORBIDDEN')) {
      return { ok: false, error: 'Tài khoản không có quyền quản trị.' };
    }
    return { ok: false, error: 'Không thể cập nhật trạng thái ticket.' };
  }
  if (!ok) return { ok: false, error: 'Không tìm thấy ticket.' };

  return { ok: true };
}

/**
 * Chỉ Admin: Mở suất Free thủ công cho người dùng khiếu nại máy chung (mục 15).
 */
export async function adminGrantFreeSlotAction(
  rawUsername: string
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) return { ok: false, error: 'Chưa đăng nhập.' };

  const username = rawUsername.trim().toLowerCase();
  if (!username) return { ok: false, error: 'Vui lòng nhập username.' };

  const supabase = await createSupabaseServerClient();
  const { data: targetUsername, error } = await supabase.rpc('admin_grant_free_slot', {
    p_username: username,
  });

  if (error) {
    if (error.message?.includes('FORBIDDEN')) {
      return { ok: false, error: 'Tài khoản không có quyền quản trị.' };
    }
    return { ok: false, error: 'Không thể mở suất miễn phí lúc này.' };
  }

  if (!targetUsername) {
    return { ok: false, error: `Không tìm thấy tài khoản "${username}".` };
  }

  return {
    ok: true,
    message: `Đã mở suất miễn phí (free_granted = true) cho tài khoản ${targetUsername}.`,
  };
}
