'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  LifeBuoy,
  Loader2,
  Tag,
} from 'lucide-react';
import { getProPlanMeta, type BillingCycle } from '@/lib/billing/plans';
import {
  createOrReuseCheckoutOrderAction,
  quoteProPriceAction,
  type ServerPriceQuote,
} from '@/lib/billing/actions';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDateTimeDisplay, formatNumber } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface CheckoutInitiatorProps {
  initialCycle: BillingCycle;
  initialPromoCode?: string;
  initialQuote: ServerPriceQuote | null;
}

export function CheckoutInitiator({
  initialCycle,
  initialPromoCode = '',
  initialQuote,
}: CheckoutInitiatorProps) {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
  const [promoInput, setPromoInput] = useState(initialPromoCode);
  const [appliedPromoCode, setAppliedPromoCode] = useState(initialPromoCode);
  const [quote, setQuote] = useState<ServerPriceQuote | null>(initialQuote);
  const [error, setError] = useState<string | null>(null);
  const [isQuoting, startQuoteTransition] = useTransition();
  const [isCreating, startCreateTransition] = useTransition();

  const planMeta = getProPlanMeta(cycle);

  const refreshQuote = (nextCycle: BillingCycle, nextCode: string) => {
    setError(null);
    startQuoteTransition(async () => {
      const res = await quoteProPriceAction(nextCycle, nextCode.trim() || null);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setQuote(res.quote);
      setAppliedPromoCode(nextCode.trim());
    });
  };

  const handleCycleChange = (nextCycle: BillingCycle) => {
    setCycle(nextCycle);
    refreshQuote(nextCycle, appliedPromoCode);
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    refreshQuote(cycle, promoInput);
  };

  const handleConfirmOrder = () => {
    setError(null);
    startCreateTransition(async () => {
      const res = await createOrReuseCheckoutOrderAction(
        cycle,
        appliedPromoCode.trim() || null
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.replace(`/app/checkout/${res.orderCode}`);
    });
  };

  const listAmount = quote?.listAmount ?? 0;
  const discountAmount = quote?.discountAmount ?? 0;
  const finalAmount = quote?.finalAmount ?? 0;
  const hasDiscount = discountAmount > 0 && finalAmount < listAmount;

  return (
    <div className="max-w-xl mx-auto py-8 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/pricing"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại bảng giá</span>
        </Link>
        <Link href="/app/support?category=payment">
          <Button variant="ghost" size="sm">
            <LifeBuoy className="w-4 h-4" />
            Hỗ trợ thanh toán
          </Button>
        </Link>
      </div>

      <div className="rounded-[12px] border border-line bg-surface p-6 sm:p-7 space-y-6 shadow-[0_1px_2px_rgb(20_33_28/0.05)]">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ledger font-semibold">
            XÁC NHẬN ĐƠN THANH TOÁN
          </p>
          <h1 className="text-[22px] font-semibold text-ink flex items-center gap-2">
            <Crown className="w-5 h-5 text-ledger" strokeWidth={2} />
            <span>{planMeta.name}</span>
          </h1>
          <p className="text-[13px] text-muted">{planMeta.durationLabel}</p>
        </div>

        {/* Chọn chu kỳ */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-[10px] border border-line bg-paper">
          {(['month', 'year'] as BillingCycle[]).map((opt) => {
            const active = cycle === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={isQuoting || isCreating}
                onClick={() => handleCycleChange(opt)}
                className={cn(
                  'h-10 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer',
                  active
                    ? 'bg-ink text-[#FFFDF8]'
                    : 'text-muted hover:text-ink hover:bg-surface'
                )}
              >
                {opt === 'month' ? 'Pro Tháng (1 tháng)' : 'Pro Năm (12 tháng)'}
              </button>
            );
          })}
        </div>

        {/* Nhập mã khuyến mại */}
        <form onSubmit={handleApplyPromo} className="space-y-2">
          <label
            htmlFor="checkout-promo-code"
            className="block text-[12px] font-semibold text-muted"
          >
            Mã khuyến mại (nếu có)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Tag className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="checkout-promo-code"
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Nhập mã giảm giá..."
                className="w-full h-10 pl-9 pr-3 rounded-[8px] border border-line bg-surface font-mono text-[13px] text-ink uppercase focus:border-ledger focus:outline-none"
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="md"
              disabled={isQuoting || isCreating}
            >
              {isQuoting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Áp dụng'}
            </Button>
          </div>
          {quote?.codeError && (
            <p className="text-[12px] text-stamp flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{quote.codeError}</span>
            </p>
          )}
        </form>

        {/* Tóm tắt số tiền tính bởi máy chủ */}
        <div className="rounded-[10px] border border-line bg-paper p-4 space-y-2.5 text-[14px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Giá niêm yết</span>
            <span
              className={cn(
                'font-mono tabular-nums',
                hasDiscount ? 'text-muted line-through' : 'font-semibold text-ink'
              )}
            >
              {formatCurrency(listAmount)}
            </span>
          </div>

          {hasDiscount && quote?.promotion && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-ledger">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Check className="w-3.5 h-3.5" strokeWidth={2.3} />
                  <span>
                    {quote.promotion.name}
                    {quote.promotion.code ? ` (${quote.promotion.code})` : ''}
                  </span>
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  -{formatCurrency(discountAmount)}
                </span>
              </div>
              <p className="text-[11px] text-muted">
                Hiệu lực đến {formatDateTimeDisplay(quote.promotion.endsAt)}
                {quote.promotion.remainingUses !== null
                  ? ` · Còn ${quote.promotion.remainingUses} lượt`
                  : ''}
              </p>
            </div>
          )}

          <div className="pt-2.5 border-t border-dashed border-line flex items-baseline justify-between gap-2">
            <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-muted">
              SỐ TIỀN THANH TOÁN
            </span>
            <span className="font-mono text-[26px] font-semibold text-ink tabular-nums">
              {formatNumber(finalAmount)}đ
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[10px] border border-stamp-border bg-stamp-soft px-3.5 py-3 flex items-start gap-2 text-[13px] text-stamp"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={isCreating || isQuoting || !quote}
          onClick={handleConfirmOrder}
        >
          {isCreating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang khởi tạo đơn...</span>
            </>
          ) : finalAmount === 0 ? (
            <>
              <span>Kích hoạt gói Pro ngay (0đ)</span>
              <ArrowRight className="w-4 h-4" />
            </>
          ) : (
            <>
              <span>Tạo mã QR thanh toán ({formatNumber(finalAmount)}đ)</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </Button>

        <p className="text-[12px] text-muted text-center">
          Giá cuối cùng được máy chủ tính và làm tròn xuống nghìn đồng. Sau khi tạo đơn, số
          tiền đơn hàng được giữ cố định trong suốt thời hạn thanh toán.
        </p>
      </div>
    </div>
  );
}
