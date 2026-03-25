export const dynamic = 'force-dynamic';

import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { Toaster } from 'sonner';
import { DashboardLayout } from '@/components/layout/DashboardLayout';

interface AccountListItem {
  id: string;
  name: string;
  isActive: boolean;
}

export default async function DashboardPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session || !session.backendToken) {
    redirect('/login');
  }

  const backendUrl = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

  let accounts: AccountListItem[] = [];
  let activeAccountId: string | undefined;
  try {
    const response = await fetch(`${backendUrl}/accounts`, {
      headers: {
        Authorization: `Bearer ${session.backendToken}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    if (response.ok) {
      accounts = (await response.json()) as AccountListItem[];
      const preferredAccount = accounts.find((account) => account.isActive) ?? accounts[0];
      activeAccountId = preferredAccount?.id;
    }
  } catch {
    accounts = [];
    activeAccountId = undefined;
  }

  return (
    <>
      <DashboardLayout
        backendUrl={process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000'}
        initialActiveAccountId={activeAccountId}
        accounts={accounts}
      >
        {children}
      </DashboardLayout>
      <Toaster richColors position="top-right" />
    </>
  );
}

