import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { listAdminOrdersAction } from '@/lib/admin/actions';
import { AdminOrdersClient } from '@/components/admin/AdminOrdersClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Quản lý Đơn hàng — InvoCheck Admin',
};

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    cycle?: string;
    page?: string;
  }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const search = params.q?.trim() || '';
  const status = params.status || 'all';
  const cycle = params.cycle || 'all';
  const page = Math.max(1, Number(params.page) || 1);

  const res = await listAdminOrdersAction({
    search,
    status,
    cycle,
    page,
    pageSize: 20,
  });

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải danh sách đơn hàng: {res.error}
      </div>
    );
  }

  return (
    <AdminOrdersClient
      initialData={res.data}
      initialQuery={{ search, status, cycle, page }}
    />
  );
}
