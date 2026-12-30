import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { getAdminPlansAndPricesAction } from '@/lib/admin/actions';
import { AdminPlansClient } from '@/components/admin/AdminPlansClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Gói & Giá — InvoCheck Admin',
};

export default async function AdminPlansPage() {
  await requireAdminPage();
  const res = await getAdminPlansAndPricesAction();

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải cấu hình gói và giá: {res.error}
      </div>
    );
  }

  return (
    <AdminPlansClient
      initialPlans={res.data.plans}
      initialPrices={res.data.prices}
    />
  );
}
