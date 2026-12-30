import { describe, expect, it } from 'vitest';
import {
  computeSinglePromotionFinalAmount,
  floorToThousandVnd,
  pickBestPromotionQuote,
  type PromotionRuleInput,
} from './pricing-math';

const NOW = new Date('2026-12-30T10:00:00+07:00').getTime();

function makePromo(overrides: Partial<PromotionRuleInput>): PromotionRuleInput {
  return {
    id: 'promo-1',
    code: null,
    name: 'Ưu đãi thử nghiệm',
    kind: 'percent',
    value: 15,
    cycles: ['month', 'year'],
    startsAt: '2026-12-01T00:00:00+07:00',
    endsAt: '2027-01-31T00:00:00+07:00',
    maxUses: null,
    perUser: 1,
    used: 0,
    enabled: true,
    ...overrides,
  };
}

describe('pricing-math', () => {
  it('làm tròn xuống nghìn đồng đúng quy tắc', () => {
    expect(floorToThousandVnd(67_150)).toBe(67_000);
    expect(floorToThousandVnd(67_999)).toBe(67_000);
    expect(floorToThousandVnd(79_000)).toBe(79_000);
    expect(floorToThousandVnd(999)).toBe(0);
    expect(floorToThousandVnd(-5000)).toBe(0);
  });

  it('chặn mức giảm vượt trần mặc định 50%', () => {
    const res = computeSinglePromotionFinalAmount({
      listAmount: 100_000,
      kind: 'percent',
      value: 80,
      maxDiscountPercent: 50,
    });
    expect(res.finalAmount).toBe(50_000);
    expect(res.discountAmount).toBe(50_000);

    const amountCapped = computeSinglePromotionFinalAmount({
      listAmount: 79_000,
      kind: 'amount',
      value: 70_000,
      maxDiscountPercent: 50,
    });
    // 50% của 79.000 = 39.500 -> 79.000 - 39.500 = 39.500 -> làm tròn xuống 39.000
    expect(amountCapped.finalAmount).toBe(39_000);
    expect(amountCapped.discountAmount).toBe(40_000);
  });

  it('hỗ trợ giá cuối 0đ khi trần cho phép giảm 100%', () => {
    const res = computeSinglePromotionFinalAmount({
      listAmount: 79_000,
      kind: 'percent',
      value: 100,
      maxDiscountPercent: 100,
    });
    expect(res.finalAmount).toBe(0);
    expect(res.discountAmount).toBe(79_000);
  });

  it('chỉ áp dụng duy nhất 1 khuyến mại có lợi nhất (không cộng dồn)', () => {
    const auto10 = makePromo({ id: 'auto', code: null, kind: 'percent', value: 10 });
    const code25 = makePromo({ id: 'code', code: 'TET25', kind: 'percent', value: 25 });

    const quote = pickBestPromotionQuote({
      cycle: 'month',
      listAmount: 79_000,
      promotions: [auto10, code25],
      promoCode: 'tet25',
      maxDiscountPercent: 50,
      nowMs: NOW,
    });

    // 25% của 79.000 = 19.750 -> 59.250 -> làm tròn xuống 59.000
    expect(quote.appliedPromotion?.id).toBe('code');
    expect(quote.finalAmount).toBe(59_000);
    expect(quote.discountAmount).toBe(20_000);
  });

  it('tự bỏ qua mã hết lượt hoặc đã đạt giới hạn perUser', () => {
    const exhausted = makePromo({
      id: 'ex',
      code: 'ONE',
      value: 40,
      maxUses: 1,
      used: 1,
    });
    const perUserDone = makePromo({
      id: 'used-me',
      code: 'ME1',
      value: 30,
      perUser: 1,
    });
    const auto5 = makePromo({ id: 'auto', code: null, value: 10 });

    const q1 = pickBestPromotionQuote({
      cycle: 'year',
      listAmount: 790_000,
      promotions: [exhausted, auto5],
      promoCode: 'ONE',
      maxDiscountPercent: 50,
      nowMs: NOW,
    });
    expect(q1.appliedPromotion?.id).toBe('auto');

    const q2 = pickBestPromotionQuote({
      cycle: 'year',
      listAmount: 790_000,
      promotions: [perUserDone],
      promoCode: 'ME1',
      maxDiscountPercent: 50,
      nowMs: NOW,
      userUsedByPromoId: { 'used-me': 1 },
    });
    expect(q2.appliedPromotion).toBeNull();
    expect(q2.finalAmount).toBe(790_000);
  });
});
