import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerAuthClaims } from '@/lib/supabase/server';
import { listMyTicketsAction } from '@/lib/support/actions';
import { AppSupportClient } from '@/components/support/AppSupportClient';
import type { TicketCategory } from '@/lib/support/constants';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Hỗ trợ & Ticket — InvoCheck',
};

const VALID_CATEGORIES = new Set<TicketCategory>([
  'support',
  'payment',
  'complaint',
  'privacy',
  'security',
]);

export default async function AppSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; subject?: string }>;
}) {
  const claims = await getServerAuthClaims();
  if (!claims?.userId) {
    redirect('/sign-in?next=%2Fapp%2Fsupport');
  }

  const [params, res] = await Promise.all([searchParams, listMyTicketsAction()]);
  const initialCategory =
    params.category && VALID_CATEGORIES.has(params.category as TicketCategory)
      ? (params.category as TicketCategory)
      : 'support';

  return (
    <AppSupportClient
      initialTickets={res.ok ? res.tickets : []}
      initialCategory={initialCategory}
      initialSubject={params.subject || ''}
    />
  );
}
