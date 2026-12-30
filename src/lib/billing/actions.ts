'use server';

import { z } from 'zod';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import { PRO_PLANS, type BillingCycle } from './plans';
import {
  buildTransferDescription,
  createPayOsClient,
  getAppBaseUrl,
  isPayOsConfigured,
} from './payos';

const ORDER_TTL_MS = 15 * 60 * 1000; // 15 phút

const cycleSchema = z.enum(['month', 'year']);
const orderCodeSchema = z.coerce.number().int().positive();

export type CheckoutOrderState = {
  orderCode: number;
  cycle: BillingCycle;
  planName: string;
  amount: number;
  status: 'pending' | 'paid' | 'cancelled' | 'expired' | 'review';
  transferContent: string;
  checkoutUrl: string | null;
  qrCode: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  proEndsAt: string | null;
};

export type CreateCheckoutResult =
  | { ok: true; orderCode: number; reused: boolean }
  | { ok: false; error: string };

export type GetOrderStatusResult =
  | { ok: true; order: CheckoutOrderState }
  | { ok: false; error: string };

/**
 * Tạo đơn thanh toán Pro mới hoặc tái sử dụng đơn pending còn hạn (mục 8).
 * Máy chủ và DB tự quyết số tiền theo chu kỳ, không nhận số tiền từ client.
 */
export async function createOrReuseCheckoutOrderAction(
  rawCycle: string
): Promise<CreateCheckoutResult> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Vui lòng đăng nhập để tạo đơn thanh toán.' };
  }

  const parsedCycle = cycleSchema.safeParse(rawCycle);
  if (!parsedCycle.success) {
    return { ok: false, error: 'Chu kỳ thanh toán không hợp lệ.' };
  }

  const cycle = parsedCycle.data;
  const plan = PRO_PLANS[cycle];
  const supabase = await createSupabaseServerClient();

  if (!isPayOsConfigured()) {
    return {
      ok: false,
      error:
        'Cổng thanh toán payOS chưa được cấu hình biến môi trường (PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY).',
    };
  }

  const expiresAtMs = Date.now() + ORDER_TTL_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  // 1. Tái sử dụng đơn đang chờ còn hạn hoặc tạo đơn mới qua RPC khoá giá trong DB
  const { data: orderRows, error: rpcErr } = await supabase.rpc(
    'create_or_reuse_my_payment_order',
    {
      p_cycle: cycle,
      p_expires_at: expiresAtIso,
    }
  );

  const created = Array.isArray(orderRows) ? orderRows[0] : null;
  if (rpcErr || !created?.order_code) {
    return { ok: false, error: 'Không thể khởi tạo đơn thanh toán lúc này.' };
  }

  const orderCode = Number(created.order_code);
  if (created.reused) {
    return { ok: true, orderCode, reused: true };
  }

  const transferDesc = buildTransferDescription(orderCode);
  const baseUrl = getAppBaseUrl();

  try {
    const payOS = createPayOsClient();
    const paymentLink = await payOS.paymentRequests.create({
      orderCode,
      amount: plan.amount,
      description: transferDesc,
      items: [
        {
          name: plan.name,
          quantity: 1,
          price: plan.amount,
        },
      ],
      expiredAt: Math.floor(expiresAtMs / 1000),
      returnUrl: `${baseUrl}/app/checkout/${orderCode}?from=return`,
      cancelUrl: `${baseUrl}/app/checkout/${orderCode}?from=cancel`,
    });

    await supabase.rpc('attach_my_payment_order_link', {
      p_order_code: orderCode,
      p_checkout_url: paymentLink.checkoutUrl,
      p_qr_code: paymentLink.qrCode,
      p_payment_link_id: paymentLink.paymentLinkId,
    });

    return { ok: true, orderCode, reused: false };
  } catch {
    await supabase.rpc('cancel_my_payment_order', { p_order_code: orderCode });

    return {
      ok: false,
      error: 'Không thể kết nối payOS để tạo mã QR thanh toán. Vui lòng thử lại.',
    };
  }
}

/**
 * Lấy trạng thái đơn thanh toán của chính người dùng (dùng cho polling mỗi 3 giây).
 * Lưu ý: KHÔNG tự kích hoạt Pro tại đây — chỉ webhook đã xác thực chữ ký mới kích hoạt.
 */
export async function getCheckoutOrderStatusAction(
  rawOrderCode: number | string
): Promise<GetOrderStatusResult> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' };
  }

  const parsedCode = orderCodeSchema.safeParse(rawOrderCode);
  if (!parsedCode.success) {
    return { ok: false, error: 'Mã đơn hàng không hợp lệ.' };
  }

  const orderCode = parsedCode.data;
  const supabase = await createSupabaseServerClient();
  const { data: order, error } = await supabase
    .from('payment_orders')
    .select('*')
    .eq('order_code', orderCode)
    .eq('user_id', claims.userId)
    .maybeSingle();

  if (error || !order) {
    return { ok: false, error: 'Không tìm thấy đơn thanh toán này.' };
  }

  let status = order.status as CheckoutOrderState['status'];
  let paidAt = order.paid_at;

  // Đối soát trực tiếp với API payOS từ máy chủ (an toàn server-to-server,
  // hỗ trợ cả localhost khi payOS không gọi được webhook lẫn khi webhook chậm).
  if ((status === 'pending' || status === 'expired') && isPayOsConfigured()) {
    try {
      const payOS = createPayOsClient();
      const remote = await payOS.paymentRequests.get(orderCode);

      if (remote.status === 'PAID' && Number(remote.amountPaid) > 0) {
        const txRef = String(remote.transactions?.[0]?.reference || '').trim();
        const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim() || '';
        const { data: outcome, error: rpcErr } = await supabase.rpc(
          'process_payos_webhook',
          {
            p_order_code: orderCode,
            p_paid_amount: Math.round(Number(remote.amountPaid)),
            p_reference: txRef,
            p_checksum_key: checksumKey,
          }
        );

        if (rpcErr?.message?.includes('WEBHOOK_SECRET_NOT_CONFIGURED')) {
          return {
            ok: false,
            error:
              'payOS đã xác nhận thanh toán thành công, nhưng bảng private_server_secrets trên Supabase chưa có hash của PAYOS_CHECKSUM_KEY để kích hoạt gói.',
          };
        }

        if (!rpcErr && (outcome === 'activated' || outcome === 'duplicate')) {
          status = 'paid';
          paidAt = new Date().toISOString();
        } else if (!rpcErr && outcome === 'review') {
          status = 'review';
        }
      } else if (remote.status === 'CANCELLED' && status === 'pending') {
        status = 'cancelled';
        await supabase.rpc('cancel_my_payment_order', { p_order_code: orderCode });
      } else if (
        remote.status === 'EXPIRED' &&
        status === 'pending'
      ) {
        status = 'expired';
        await supabase.rpc('expire_my_payment_order', { p_order_code: orderCode });
      }
    } catch {
      // Nếu tạm mất kết nối tới payOS, vẫn dùng trạng thái hiện tại trong DB
    }
  }

  // Nếu đơn vẫn đang pending nhưng đã quá hạn 15 phút -> cập nhật trạng thái expired
  if (status === 'pending' && new Date(order.expires_at).getTime() <= Date.now()) {
    status = 'expired';
    await supabase.rpc('expire_my_payment_order', { p_order_code: orderCode });
  }

  let proEndsAt: string | null = null;
  if (status === 'paid') {
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('ends_at')
      .eq('order_code', orderCode)
      .eq('user_id', claims.userId)
      .maybeSingle();
    proEndsAt = sub?.ends_at ?? null;
  }

  const cycle: BillingCycle = order.cycle === 'year' ? 'year' : 'month';

  return {
    ok: true,
    order: {
      orderCode: Number(order.order_code),
      cycle,
      planName: PRO_PLANS[cycle].name,
      amount: Number(order.amount),
      status,
      transferContent: buildTransferDescription(Number(order.order_code)),
      checkoutUrl: order.checkout_url,
      qrCode: order.qr_code,
      expiresAt: order.expires_at,
      paidAt,
      createdAt: order.created_at,
      proEndsAt,
    },
  };
}

/**
 * Huỷ đơn đang chờ thanh toán theo yêu cầu người dùng.
 */
export async function cancelCheckoutOrderAction(
  rawOrderCode: number | string
): Promise<{ ok: boolean; error?: string }> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' };
  }

  const parsedCode = orderCodeSchema.safeParse(rawOrderCode);
  if (!parsedCode.success) {
    return { ok: false, error: 'Mã đơn hàng không hợp lệ.' };
  }

  const orderCode = parsedCode.data;
  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from('payment_orders')
    .select('order_code, status')
    .eq('order_code', orderCode)
    .eq('user_id', claims.userId)
    .maybeSingle();

  if (!order) {
    return { ok: false, error: 'Không tìm thấy đơn thanh toán.' };
  }

  if (order.status !== 'pending') {
    return { ok: true };
  }

  if (isPayOsConfigured()) {
    try {
      const payOS = createPayOsClient();
      await payOS.paymentRequests.cancel(orderCode, 'Nguoi dung huy don');
    } catch {
      // Vẫn đánh dấu huỷ nội bộ nếu link đã hết hạn phía payOS
    }
  }

  await supabase.rpc('cancel_my_payment_order', { p_order_code: orderCode });
  return { ok: true };
}

/**
 * Chỉ Admin: đăng ký / xác nhận URL webhook với payOS bằng payOS.webhooks.confirm().
 */
export async function confirmPayOsWebhookAction(): Promise<{
  ok: boolean;
  webhookUrl?: string;
  error?: string;
}> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Chưa đăng nhập.' };
  }

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', claims.userId)
    .maybeSingle();

  if (!profile?.is_admin) {
    return { ok: false, error: 'Không có quyền quản trị.' };
  }

  if (!isPayOsConfigured()) {
    return { ok: false, error: 'Chưa cấu hình khóa payOS trên máy chủ.' };
  }

  const webhookUrl = `${getAppBaseUrl()}/api/payos/webhook`;
  try {
    const payOS = createPayOsClient();
    await payOS.webhooks.confirm(webhookUrl);
    return { ok: true, webhookUrl };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `payOS từ chối xác nhận webhook: ${err.message}`
          : 'Không thể đăng ký webhook với payOS.',
    };
  }
}
