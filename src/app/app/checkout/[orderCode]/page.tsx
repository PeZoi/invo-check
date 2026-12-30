import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { getCheckoutOrderStatusAction } from '@/lib/billing/actions';
import { CheckoutOrderView } from '@/components/billing/CheckoutOrderView';
import { Button } from '@/components/ui/Button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Trạng thái đơn thanh toán — InvoCheck',
};

export default async function CheckoutOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderCode: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const claims = await getServerAuthClaims();
  const { orderCode } = await params;
  const query = await searchParams;

  if (!claims?.userId) {
    redirect(`/sign-in?next=${encodeURIComponent(`/app/checkout/${orderCode}`)}`);
  }

  const res = await getCheckoutOrderStatusAction(orderCode);
  if (!res.ok) {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="rounded-[12px] border border-line bg-surface p-7 text-center space-y-4">
          <h1 className="text-[20px] font-semibold text-ink">
            Không tìm thấy đơn thanh toán
          </h1>
          <p className="text-[14px] text-muted">{res.error}</p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <Link href="/pricing">
              <Button variant="primary" size="md">
                Xem bảng giá
              </Button>
            </Link>
            <Link href="/app/support?category=payment">
              <Button variant="secondary" size="md">
                Gửi hỗ trợ
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <CheckoutOrderView initialOrder={res.order} fromParam={query.from} />;
}
