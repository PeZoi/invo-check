import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { listAdminUsersAction } from '@/lib/admin/actions';
import { AdminUsersClient } from '@/components/admin/AdminUsersClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Quản lý Người dùng — InvoCheck Admin',
};

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    plan?: string;
    filter?: string;
    page?: string;
  }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const search = params.q?.trim() || '';
  const plan = params.plan || 'all';
  const filter = params.filter || 'all';
  const page = Math.max(1, Number(params.page) || 1);

  const res = await listAdminUsersAction({
    search,
    plan,
    filter,
    page,
    pageSize: 20,
  });

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải danh sách người dùng: {res.error}
      </div>
    );
  }

  return (
    <AdminUsersClient
      initialData={res.data}
      initialQuery={{ search, plan, filter, page }}
    />
  );
}
