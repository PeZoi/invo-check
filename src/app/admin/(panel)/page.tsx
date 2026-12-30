import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { getAdminOverviewAction } from '@/lib/admin/actions';
import { AdminOverviewClient } from '@/components/admin/AdminOverviewClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Tổng quan Quản trị — InvoCheck',
};

export default async function AdminOverviewPage() {
  await requireAdminPage();
  const res = await getAdminOverviewAction();

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải dữ liệu tổng quan: {res.error}
      </div>
    );
  }

  return <AdminOverviewClient data={res.data} />;
}
