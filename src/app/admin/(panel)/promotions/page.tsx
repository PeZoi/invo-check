import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { listAdminPromotionsAction } from '@/lib/admin/phase2-actions';
import { AdminPromotionsClient } from '@/components/admin/AdminPromotionsClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Khuyến mại — InvoCheck Admin',
};

export default async function AdminPromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; state?: string; page?: string }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const search = params.q?.trim() || '';
  const state = params.state || 'all';
  const page = Math.max(1, Number(params.page) || 1);

  const res = await listAdminPromotionsAction({
    search,
    state,
    page,
    pageSize: 20,
  });

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải danh sách khuyến mại: {res.error}
      </div>
    );
  }

  return (
    <AdminPromotionsClient
      initialData={res.data}
      initialQuery={{ search, state, page }}
    />
  );
}
