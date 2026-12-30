import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { listAdminTicketsAction } from '@/lib/support/actions';
import { AdminTicketsClient } from '@/components/support/AdminTicketsClient';
import { Button } from '@/components/ui/Button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Quản trị Ticket — InvoCheck',
};

export default async function AdminTicketsPage() {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    redirect('/sign-in?next=%2Fadmin%2Ftickets');
  }

  const res = await listAdminTicketsAction();
  if (!res.ok) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[12px] border border-line bg-surface p-7 text-center space-y-4">
          <h1 className="text-[20px] font-semibold text-ink">
            Không có quyền truy cập
          </h1>
          <p className="text-[14px] text-muted">{res.error}</p>
          <Link href="/app">
            <Button variant="primary" size="md">
              Quay lại ứng dụng
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return <AdminTicketsClient initialTickets={res.tickets} />;
}
