import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { getAdminCmsContentAction } from '@/lib/admin/phase2-actions';
import { AdminContentClient } from '@/components/admin/AdminContentClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Quản lý Nội dung — InvoCheck Admin',
};

export default async function AdminContentPage() {
  await requireAdminPage();
  const res = await getAdminCmsContentAction();

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải dữ liệu nội dung: {res.error}
      </div>
    );
  }

  return (
    <AdminContentClient
      initialDocuments={res.data.documents}
      initialAnnouncement={res.data.topAnnouncement}
      initialPlanNotice={res.data.planChangeNotice}
    />
  );
}
