import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/admin/guard';
import { getAdminSecurityOverviewAction } from '@/lib/admin/phase2-actions';
import { AdminSecurityClient } from '@/components/admin/AdminSecurityClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bảo mật — InvoCheck Admin',
};

const VALID_TABS = [
  'devices',
  'claims',
  'claim_rejected',
  'signin_failed',
  'emails',
] as const;

type SecurityTab = (typeof VALID_TABS)[number];

export default async function AdminSecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; page?: string }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const tab: SecurityTab = VALID_TABS.includes(params.tab as SecurityTab)
    ? (params.tab as SecurityTab)
    : 'devices';
  const search = params.q?.trim() || '';
  const page = Math.max(1, Number(params.page) || 1);

  const res = await getAdminSecurityOverviewAction({
    tab,
    search,
    page,
    pageSize: 20,
  });

  if (!res.ok) {
    return (
      <div className="rounded-[12px] border border-stamp-border bg-stamp-soft p-6 text-[14px] text-stamp">
        Không thể tải dữ liệu bảo mật: {res.error}
      </div>
    );
  }

  return (
    <AdminSecurityClient
      initialData={res.data}
      initialQuery={{ tab, search, page }}
    />
  );
}
