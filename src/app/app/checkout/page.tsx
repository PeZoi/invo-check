import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { parseBillingCycle } from '@/lib/billing/plans';
import { quoteProPriceAction } from '@/lib/billing/actions';
import { CheckoutInitiator } from '@/components/billing/CheckoutInitiator';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Thanh toán gói Pro — InvoCheck',
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string; promo?: string }>;
}) {
  const claims = await getServerAuthClaims();
  const params = await searchParams;
  const cycle = parseBillingCycle(params.cycle);
  const initialPromoCode = params.promo?.trim() || '';

  if (!claims?.userId) {
    const target = `/app/checkout?cycle=${cycle}${initialPromoCode ? `&promo=${encodeURIComponent(initialPromoCode)}` : ''}`;
    redirect(`/sign-in?next=${encodeURIComponent(target)}`);
  }

  const quoteRes = await quoteProPriceAction(cycle, initialPromoCode || null);

  return (
    <CheckoutInitiator
      initialCycle={cycle}
      initialPromoCode={initialPromoCode}
      initialQuote={quoteRes.ok ? quoteRes.quote : null}
    />
  );
}
