import type { BillingCycle } from './types';

export interface PromotionRuleInput {
  id: string;
  code: string | null;
  name: string;
  kind: 'percent' | 'amount';
  value: number;
  cycles: BillingCycle[];
  startsAt: string;
  endsAt: string;
  maxUses: number | null;
  perUser: number;
  used: number;
  enabled: boolean;
}

export interface CalculatedPriceQuote {
  cycle: BillingCycle;
  listAmount: number;
  discountAmount: number;
  finalAmount: number;
  appliedPromotion: PromotionRuleInput | null;
}

/**
 * Làm tròn xuống bội số nghìn đồng (đồng bộ 100% với PostgreSQL quote_pro_price).
 */
export function floorToThousandVnd(amount: number): number {
  const nonNegative = Math.max(0, Math.floor(amount));
  return Math.floor(nonNegative / 1000) * 1000;
}

/**
 * Tính giá cuối sau khi áp dụng 1 khuyến mại đơn lẻ, tôn trọng trần maxDiscountPercent.
 */
export function computeSinglePromotionFinalAmount(params: {
  listAmount: number;
  kind: 'percent' | 'amount';
  value: number;
  maxDiscountPercent: number;
}): { finalAmount: number; discountAmount: number } {
  const list = Math.max(0, Math.floor(params.listAmount));
  const capPct = Math.min(100, Math.max(0, params.maxDiscountPercent));

  const rawDiscount =
    params.kind === 'percent'
      ? Math.floor((list * params.value) / 100)
      : Math.floor(params.value);

  const maxAllowedDiscount = Math.floor((list * capPct) / 100);
  const cappedDiscount = Math.min(Math.max(0, rawDiscount), maxAllowedDiscount);
  const finalAmount = floorToThousandVnd(list - cappedDiscount);
  const discountAmount = Math.max(0, list - finalAmount);

  return { finalAmount, discountAmount };
}

/**
 * Chọn duy nhất 1 khuyến mại có lợi nhất (giá cuối thấp nhất) từ danh sách hợp lệ.
 */
export function pickBestPromotionQuote(params: {
  cycle: BillingCycle;
  listAmount: number;
  promotions: PromotionRuleInput[];
  promoCode?: string | null;
  maxDiscountPercent: number;
  nowMs?: number;
  userUsedByPromoId?: Record<string, number>;
}): CalculatedPriceQuote {
  const now = params.nowMs ?? Date.now();
  const normalizedCode = params.promoCode?.trim().toLowerCase() || null;
  const userUsedMap = params.userUsedByPromoId ?? {};

  const eligible = params.promotions.filter((p) => {
    if (!p.enabled) return false;
    if (!p.cycles.includes(params.cycle)) return false;
    const startMs = new Date(p.startsAt).getTime();
    const endMs = new Date(p.endsAt).getTime();
    if (now < startMs || now >= endMs) return false;
    if (p.maxUses !== null && p.used >= p.maxUses) return false;
    if ((userUsedMap[p.id] ?? 0) >= p.perUser) return false;
    if (p.code === null) return true;
    return normalizedCode !== null && p.code.trim().toLowerCase() === normalizedCode;
  });

  let best: CalculatedPriceQuote = {
    cycle: params.cycle,
    listAmount: params.listAmount,
    discountAmount: 0,
    finalAmount: params.listAmount,
    appliedPromotion: null,
  };

  for (const promo of eligible) {
    const calc = computeSinglePromotionFinalAmount({
      listAmount: params.listAmount,
      kind: promo.kind,
      value: promo.value,
      maxDiscountPercent: params.maxDiscountPercent,
    });
    if (calc.finalAmount >= params.listAmount) continue;

    const isBetter =
      calc.finalAmount < best.finalAmount ||
      (calc.finalAmount === best.finalAmount &&
        promo.code !== null &&
        best.appliedPromotion?.code === null);

    if (isBetter) {
      best = {
        cycle: params.cycle,
        listAmount: params.listAmount,
        discountAmount: calc.discountAmount,
        finalAmount: calc.finalAmount,
        appliedPromotion: promo,
      };
    }
  }

  return best;
}
