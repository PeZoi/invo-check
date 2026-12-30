import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { listAdminAuditLogsAction } from '@/lib/admin/phase2-actions';
import { AdminAuditClient } from '@/components/admin/AdminAuditClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Nhật ký thay đổi — InvoCheck Admin',
};

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    action?: string;
    admin?: string;
    page?: string;
  }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const search = params.q?.trim() || '';
  const action = params.action || 'all';
  const adminUsername = params.admin || 'all';
  const page = Math.max(1, Number(params.page) || 1);

  const res = await listAdminAuditLogsAction({
    search,
    action,
    adminUsername,
    page,
    pageSize: 25,
  });

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải nhật ký thay đổi: {res.error}
      </div>
    );
  }

  return (
    <AdminAuditClient
      initialData={res.data}
      initialQuery={{ search, action, adminUsername, page }}
    />
  );
}
