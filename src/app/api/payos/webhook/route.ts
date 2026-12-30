import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { Webhook } from '@payos/node';
import type { Database } from '@/types/database';
import { createPayOsClient, isPayOsConfigured } from '@/lib/billing/payos';

export const runtime = 'nodejs';

/**
 * POST /api/payos/webhook
 * - Xác thực chữ ký bằng payOS.webhooks.verify(body) — chữ ký sai trả 400.
 * - Dùng Publishable Key gọi RPC process_payos_webhook xác thực bằng hash của PAYOS_CHECKSUM_KEY
 *   lưu trong bảng private_server_secrets (không cần SUPABASE_SERVICE_ROLE_KEY).
 * - Đơn không tồn tại (vd: lần gọi thử khi confirm webhook) vẫn trả 200.
 * - Ghi payment_events theo reference để chống xử lý hai lần (chỉ lưu mã đơn, số tiền, mã tham chiếu).
 * - Sai số tiền -> đặt status = 'review', không kích hoạt gói.
 */
export async function POST(request: Request) {
  if (!isPayOsConfigured()) {
    return NextResponse.json(
      { error: 'Payment gateway not configured' },
      { status: 503 }
    );
  }

  let rawBody: Webhook;
  try {
    rawBody = (await request.json()) as Webhook;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  let verifiedData;
  try {
    const payOS = createPayOsClient();
    verifiedData = await payOS.webhooks.verify(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  // Chỉ xử lý khi payOS báo giao dịch thành công
  const isSuccess =
    rawBody.code === '00' && rawBody.success === true && verifiedData.code === '00';
  if (!isSuccess) {
    return NextResponse.json({ ok: true, ignored: 'not_success' }, { status: 200 });
  }

  const orderCode = Number(verifiedData.orderCode);
  const paidAmount = Math.round(Number(verifiedData.amount));
  const reference = String(verifiedData.reference || '').trim();

  if (!Number.isFinite(orderCode) || orderCode <= 0) {
    return NextResponse.json({ ok: true, ignored: 'invalid_order_code' }, { status: 200 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim() || '';

  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: outcome, error } = await supabase.rpc('process_payos_webhook', {
    p_order_code: orderCode,
    p_paid_amount: paidAmount,
    p_reference: reference,
    p_checksum_key: checksumKey,
  });

  if (error) {
    if (error.message?.includes('WEBHOOK_SECRET_NOT_CONFIGURED')) {
      return NextResponse.json(
        { error: 'Webhook secret not initialized in database' },
        { status: 503 }
      );
    }
    if (error.message?.includes('UNAUTHORIZED_WEBHOOK')) {
      return NextResponse.json({ error: 'Unauthorized webhook' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Failed to process payment webhook' }, { status: 500 });
  }

  if (outcome === 'order_not_found') {
    return NextResponse.json({ ok: true, ignored: 'order_not_found' }, { status: 200 });
  }
  if (outcome === 'duplicate') {
    return NextResponse.json({ ok: true, duplicate: true }, { status: 200 });
  }
  if (outcome === 'review') {
    return NextResponse.json({ ok: true, status: 'review' }, { status: 200 });
  }

  return NextResponse.json({ ok: true, activated: true }, { status: 200 });
}
