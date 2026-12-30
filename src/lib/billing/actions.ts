'use server';

import { z } from 'zod';
import { createSupabaseServerClient, getServerAuthClaims } from '@/lib/supabase/server';
import { requireAdminAction } from '@/lib/admin/guard';
import { getProPlanMeta, type BillingCycle } from './plans';
import {
  buildTransferDescription,
  createPayOsClient,
  getAppBaseUrl,
  isPayOsConfigured,
} from './payos';

const cycleSchema = z.enum(['month', 'year']);
const orderCodeSchema = z.coerce.number().int().positive();
const promoCodeSchema = z.string().trim().max(64).optional().nullable();

export interface ServerPriceQuote {
  cycle: BillingCycle;
  listAmount: number;
  discountAmount: number;
  finalAmount: number;
  codeError: string | null;
  promotion: {
    id: string;
    code: string | null;
    name: string;
    kind: 'percent' | 'amount';
    value: number;
    endsAt: string;
    maxUses: number | null;
    remainingUses: number | null;
  } | null;
}

export type CheckoutOrderState = {
  orderCode: number;
  cycle: BillingCycle;
  planName: string;
  listAmount: number;
  discountAmount: number;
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
  | { ok: true; orderCode: number; reused: boolean; activatedImmediately: boolean }
  | { ok: false; error: string };

export type GetOrderStatusResult =
  | { ok: true; order: CheckoutOrderState }
  | { ok: false; error: string };

function mapCheckoutRpcError(err: { message?: string } | null | undefined): string {
  const msg = (err?.message || '').toUpperCase();
  if (msg.includes('ACCOUNT_LOCKED')) {
    return 'Tài khoản đang tạm khoá, không thể tạo đơn thanh toán mới.';
  }
  if (msg.includes('PROMO_NOT_FOUND')) {
    return 'Mã khuyến mại không tồn tại.';
  }
  if (msg.includes('PROMO_INACTIVE')) {
    return 'Mã khuyến mại hiện chưa bật hoặc đã hết thời gian áp dụng.';
  }
  if (msg.includes('PROMO_CYCLE_MISMATCH')) {
    return 'Mã khuyến mại không áp dụng cho chu kỳ đã chọn.';
  }
  if (msg.includes('PROMO_EXHAUSTED')) {
    return 'Mã khuyến mại đã hết lượt sử dụng.';
  }
  if (msg.includes('PROMO_USER_LIMIT')) {
    return 'Bạn đã dùng hết số lượt cho phép của mã khuyến mại này.';
  }
  if (msg.includes('PRICE_NOT_CONFIGURED')) {
    return 'Chưa có mức giá hiệu hành cho gói Pro. Vui lòng thử lại sau.';
  }
  return 'Không thể khởi tạo đơn thanh toán lúc này.';
}

/**
 * Báo giá gói Pro hoàn toàn từ máy chủ (tự lấy giá hiện hành, chọn 1 khuyến mại có lợi nhất,
 * làm tròn xuống nghìn đồng).
 */
export async function quoteProPriceAction(
  rawCycle: string,
  rawPromoCode?: string | null
): Promise<{ ok: true; quote: ServerPriceQuote } | { ok: false; error: string }> {
  const parsedCycle = cycleSchema.safeParse(rawCycle);
  if (!parsedCycle.success) {
    return { ok: false, error: 'Chu kỳ thanh toán không hợp lệ.' };
  }

  const parsedCode = promoCodeSchema.safeParse(rawPromoCode);
  const promoCode = parsedCode.success ? parsedCode.data || null : null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('quote_pro_price', {
    p_cycle: parsedCycle.data,
    p_promo_code: promoCode,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: mapCheckoutRpcError(error) };
  }

  const obj = data as Record<string, unknown>;
  const promoObj =
    obj.promotion && typeof obj.promotion === 'object' && !Array.isArray(obj.promotion)
      ? (obj.promotion as Record<string, unknown>)
      : null;

  return {
    ok: true,
    quote: {
      cycle: parsedCycle.data,
      listAmount: Number(obj.list_amount ?? 0),
      discountAmount: Number(obj.discount_amount ?? 0),
      finalAmount: Number(obj.final_amount ?? 0),
      codeError: typeof obj.code_error === 'string' ? obj.code_error : null,
      promotion: promoObj
        ? {
            id: String(promoObj.id ?? ''),
            code: typeof promoObj.code === 'string' ? promoObj.code : null,
            name: String(promoObj.name ?? ''),
            kind: promoObj.kind === 'amount' ? 'amount' : 'percent',
            value: Number(promoObj.value ?? 0),
            endsAt: String(promoObj.ends_at ?? ''),
            maxUses:
              promoObj.max_uses !== null && promoObj.max_uses !== undefined
                ? Number(promoObj.max_uses)
                : null,
            remainingUses:
              promoObj.remaining_uses !== null && promoObj.remaining_uses !== undefined
                ? Number(promoObj.remaining_uses)
                : null,
          }
        : null,
    },
  };
}

/**
 * Tạo đơn thanh toán Pro mới hoặc tái sử dụng đơn pending còn hạn.
 * - Máy chủ và DB tự quyết giá gốc, khuyến mại tốt nhất, làm tròn nghìn và hạn thanh toán.
 * - Nếu giá cuối = 0đ: kích hoạt Pro ngay trong DB không qua payOS, vẫn ghi đơn đầy đủ.
 */
export async function createOrReuseCheckoutOrderAction(
  rawCycle: string,
  rawPromoCode?: string | null
): Promise<CreateCheckoutResult> {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    return { ok: false, error: 'Vui lòng đăng nhập để tạo đơn thanh toán.' };
  }

  const parsedCycle = cycleSchema.safeParse(rawCycle);
  if (!parsedCycle.success) {
    return { ok: false, error: 'Chu kỳ thanh toán không hợp lệ.' };
  }

  const parsedCode = promoCodeSchema.safeParse(rawPromoCode);
  const promoCode = parsedCode.success ? parsedCode.data || null : null;

  const cycle = parsedCycle.data;
  const planMeta = getProPlanMeta(cycle);
  const supabase = await createSupabaseServerClient();

  const { data: orderRows, error: rpcErr } = await supabase.rpc(
    'create_or_reuse_my_payment_order',
    {
      p_cycle: cycle,
      p_promo_code: promoCode,
    }
  );

  const created = Array.isArray(orderRows) ? orderRows[0] : null;
  if (rpcErr || !created?.order_code) {
    return { ok: false, error: mapCheckoutRpcError(rpcErr) };
  }

  const orderCode = Number(created.order_code);
  const finalAmount = Number(created.amount ?? 0);

  // Đơn 0đ đã được DB kích hoạt ngay -> không đi qua payOS
  if (finalAmount === 0 || created.status === 'paid') {
    return { ok: true, orderCode, reused: false, activatedImmediately: true };
  }

  if (created.reused) {
    return { ok: true, orderCode, reused: true, activatedImmediately: false };
  }

  if (!isPayOsConfigured()) {
    await supabase.rpc('cancel_my_payment_order', { p_order_code: orderCode });
    console.error(
      '[InvoCheck] Thiếu biến môi trường PAYOS_CLIENT_ID / PAYOS_API_KEY / PAYOS_CHECKSUM_KEY.'
    );
    return {
      ok: false,
      error:
        'Cổng thanh toán chuyển khoản QR đang tạm bảo trì. Vui lòng thử lại sau hoặc liên hệ hỗ trợ.',
    };
  }

  const transferDesc = buildTransferDescription(orderCode);
  const baseUrl = getAppBaseUrl();
  const expiresAtUnix = Math.floor(new Date(created.expires_at).getTime() / 1000);

  try {
    const payOS = createPayOsClient();
    const paymentLink = await payOS.paymentRequests.create({
      orderCode,
      amount: finalAmount,
      description: transferDesc,
      items: [
        {
          name: planMeta.name,
          quantity: 1,
          price: finalAmount,
        },
      ],
      expiredAt: expiresAtUnix,
      returnUrl: `${baseUrl}/app/checkout/${orderCode}?from=return`,
      cancelUrl: `${baseUrl}/app/checkout/${orderCode}?from=cancel`,
    });

    await supabase.rpc('attach_my_payment_order_link', {
      p_order_code: orderCode,
      p_checkout_url: paymentLink.checkoutUrl,
      p_qr_code: paymentLink.qrCode,
      p_payment_link_id: paymentLink.paymentLinkId,
    });

    return { ok: true, orderCode, reused: false, activatedImmediately: false };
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

  if (
    (status === 'pending' || status === 'expired') &&
    Number(order.amount) > 0 &&
    isPayOsConfigured()
  ) {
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
          console.error(
            '[InvoCheck] Bảng private_server_secrets chưa có hash PAYOS_CHECKSUM_KEY.'
          );
          return {
            ok: false,
            error:
              'Thanh toán đã được ghi nhận nhưng gói chưa tự động kích hoạt. Vui lòng gửi mã đơn tại mục Hỗ trợ thanh toán để được xử lý ngay.',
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
      } else if (remote.status === 'EXPIRED' && status === 'pending') {
        status = 'expired';
        await supabase.rpc('expire_my_payment_order', { p_order_code: orderCode });
      }
    } catch {
      // Giữ trạng thái DB hiện tại nếu payOS tạm chậm
    }
  }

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
  const amount = Number(order.amount);
  const discountAmount = Number(order.discount_amount ?? 0);
  const listAmount = Number(order.list_amount ?? amount + discountAmount);

  return {
    ok: true,
    order: {
      orderCode: Number(order.order_code),
      cycle,
      planName: getProPlanMeta(cycle).name,
      listAmount,
      discountAmount,
      amount,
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
 * Huỷ đơn đang chờ thanh toán theo yêu cầu người dùng (tự trả lượt mã giảm giá nếu có).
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
    .select('order_code, status, amount')
    .eq('order_code', orderCode)
    .eq('user_id', claims.userId)
    .maybeSingle();

  if (!order) {
    return { ok: false, error: 'Không tìm thấy đơn thanh toán.' };
  }

  if (order.status !== 'pending') {
    return { ok: true };
  }

  if (Number(order.amount) > 0 && isPayOsConfigured()) {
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
 * Chỉ Admin (kiểm tra bảng admins): đăng ký / xác nhận URL webhook với payOS.
 */
export async function confirmPayOsWebhookAction(): Promise<{
  ok: boolean;
  webhookUrl?: string;
  error?: string;
}> {
  const auth = await requireAdminAction();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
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
