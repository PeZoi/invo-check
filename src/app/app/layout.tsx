import type { ReactNode } from 'react';
import { AppDataProvider } from '@/context/AppDataContext';
import { AppShell } from '@/components/layout/AppShell';
import { loadAppBootstrapData } from '@/lib/data/bootstrap';

export const dynamic = 'force-dynamic';

export default async function AppSectionLayout({
  children,
}: {
  children: ReactNode;
}) {
  const initialData = await loadAppBootstrapData();

  return (
    <AppDataProvider initialData={initialData}>
      <AppShell>{children}</AppShell>
    </AppDataProvider>
  );
}
