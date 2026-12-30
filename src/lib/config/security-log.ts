import { createClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/types/database';

export type SecurityEventType =
  | 'signin_failed'
  | 'device_limit_hit'
  | 'invoice_claim_rejected'
  | 'email_sent'
  | 'webhook_error';

/**
 * Ghi nhận sự kiện bảo mật nhẹ (không bao giờ lưu mật khẩu, email gốc hay nội dung hoá đơn).
 * Lỗi kết nối sẽ bị bỏ qua để không bao giờ làm gián đoạn luồng chính.
 */
export async function recordSecurityEventSafe(
  eventType: SecurityEventType,
  actorRef?: string | null,
  meta?: Record<string, unknown>
): Promise<void> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;

    const client = createClient<Database>(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    await client.rpc('record_security_event', {
      p_event_type: eventType,
      p_actor_ref: actorRef ?? undefined,
      p_meta: (meta ?? {}) as Json,
    });
  } catch {
    // Bỏ qua nếu chưa chạy migration hoặc tạm mất kết nối
  }
}
