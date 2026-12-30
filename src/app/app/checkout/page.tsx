import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { parseBillingCycle } from '@/lib/billing/plans';
import { CheckoutInitiator } from '@/components/billing/CheckoutInitiator';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Thanh toán gói Pro — InvoCheck',
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const claims = await getServerAuthClaims();
  const params = await searchParams;
  const cycle = parseBillingCycle(params.cycle);

  if (!claims?.userId) {
    redirect(`/sign-in?next=${encodeURIComponent(`/app/checkout?cycle=${cycle}`)}`);
  }

  return <CheckoutInitiator initialCycle={cycle} />;
}
