'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Crown, LifeBuoy, Loader2 } from 'lucide-react';
import { PRO_PLANS, type BillingCycle } from '@/lib/billing/plans';
import { createOrReuseCheckoutOrderAction } from '@/lib/billing/actions';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils/format';

export function CheckoutInitiator({ initialCycle }: { initialCycle: BillingCycle }) {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    void createOrReuseCheckoutOrderAction(cycle).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.replace(`/app/checkout/${res.orderCode}`);
    });

    return () => {
      cancelled = true;
    };
  }, [cycle, retryTick, router]);

  const plan = PRO_PLANS[cycle];

  return (
    <div className="max-w-xl mx-auto py-10 space-y-6">
      <div className="rounded-[12px] border border-line bg-surface p-7 text-center space-y-4 shadow-[0_1px_2px_rgb(20_33_28/0.05)]">
        {!error ? (
          <>
            <div className="w-12 h-12 mx-auto rounded-full bg-ledger-soft text-ledger flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <h1 className="text-[20px] font-semibold text-ink">
                Đang tạo đơn thanh toán {plan.shortLabel}
              </h1>
              <p className="text-[14px] text-muted">
                Số tiền:{' '}
                <strong className="font-mono text-ink">{formatCurrency(plan.amount)}</strong> ·
                Đang khởi tạo mã QR chuyển khoản qua payOS...
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="w-12 h-12 mx-auto rounded-full bg-stamp-soft text-stamp flex items-center justify-center">
              <AlertCircle className="w-6 h-6" strokeWidth={2} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-[20px] font-semibold text-ink">
                Không thể tạo đơn thanh toán
              </h1>
              <p className="text-[14px] text-stamp leading-relaxed">{error}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <Button
                variant="primary"
                size="md"
                onClick={() => setRetryTick((t) => t + 1)}
              >
                Thử tạo lại
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => setCycle(cycle === 'year' ? 'month' : 'year')}
              >
                <Crown className="w-4 h-4" />
                Đổi sang {cycle === 'year' ? 'Pro Tháng' : 'Pro Năm'}
              </Button>
              <Link href="/app/support?category=payment">
                <Button variant="ghost" size="md">
                  <LifeBuoy className="w-4 h-4" />
                  Tạo ticket hỗ trợ
                </Button>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
