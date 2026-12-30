import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { getAdminSettingsAndAdminsAction } from '@/lib/admin/phase2-actions';
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cài đặt hệ thống — InvoCheck Admin',
};

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const res = await getAdminSettingsAndAdminsAction();

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải cài đặt hệ thống: {res.error}
      </div>
    );
  }

  return (
    <AdminSettingsClient
      initialSettings={res.data.settings}
      initialAdmins={res.data.admins}
      currentAdminId={res.data.currentAdminId}
    />
  );
}
