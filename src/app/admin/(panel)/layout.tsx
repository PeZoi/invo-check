import type { ReactNode } from 'react';
import { requireAdminPage } from '@/lib/admin/guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

export default async function AdminPanelLayout({
  children,
}: {
  children: ReactNode;
}) {
  const ctx = await requireAdminPage();

  // Lấy nhẹ số lượng badge cho sidebar (review orders & overdue tickets)
  let counts = { reviewOrders: 0, overdueTickets: 0 };
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.rpc('admin_get_overview');
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const actionReq = (data as Record<string, unknown>).action_required as
        | Record<string, unknown>
        | undefined;
      counts = {
        reviewOrders: Number(actionReq?.review_orders ?? 0),
        overdueTickets: Number(actionReq?.overdue_tickets ?? 0),
      };
    }
  } catch {
    counts = { reviewOrders: 0, overdueTickets: 0 };
  }

  return (
    <AdminShell username={ctx.username} counts={counts}>
      {children}
    </AdminShell>
  );
}
