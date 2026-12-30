import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { listAdminTicketsPaginatedAction } from '@/lib/admin/actions';
import { AdminTicketsTableClient } from '@/components/admin/AdminTicketsTableClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Quản trị Ticket — InvoCheck Admin',
};

export default async function AdminTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    status?: string;
    sla?: string;
    page?: string;
  }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const search = params.q?.trim() || '';
  const category = params.category || 'all';
  const status = params.status || 'all';
  const sla = params.sla || 'all';
  const page = Math.max(1, Number(params.page) || 1);

  const res = await listAdminTicketsPaginatedAction({
    search,
    category,
    status,
    sla,
    page,
    pageSize: 20,
  });

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải danh sách ticket: {res.error}
      </div>
    );
  }

  return (
    <AdminTicketsTableClient
      initialData={res.data}
      initialQuery={{ search, category, status, sla, page }}
    />
  );
}
