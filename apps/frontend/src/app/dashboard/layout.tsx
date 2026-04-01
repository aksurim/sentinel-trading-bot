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

  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

  let accounts: AccountListItem[] = [];
  let activeAccountId: string | undefined;
  try {
    console.log(`[Dashboard] Fetching accounts from: ${backendUrl}/accounts`);
    console.log(`[Dashboard] Token exists: ${!!session.backendToken}`);

    const response = await fetch(`${backendUrl}/accounts`, {
      headers: {
        Authorization: `Bearer ${session.backendToken}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    console.log(`[Dashboard] Accounts response status: ${response.status}`);

    if (response.ok) {
      accounts = (await response.json()) as AccountListItem[];
      console.log(`[Dashboard] Loaded ${accounts.length} accounts`);
      const preferredAccount = accounts.find((account) => account.isActive) ?? accounts[0];
      activeAccountId = preferredAccount?.id;
      console.log(`[Dashboard] Active account ID: ${activeAccountId}`);
    } else {
      const errorText = await response.text();
      console.error(`[Dashboard] Fetch failed with status ${response.status}: ${errorText}`);
    }
  } catch (error) {
    console.error(`[Dashboard] Exception fetching accounts:`, error);
    accounts = [];
    activeAccountId = undefined;
  }

  return (
    <>
      <DashboardLayout
        backendUrl={backendUrl}
        initialActiveAccountId={activeAccountId}
        accounts={accounts}
      >
        {children}
      </DashboardLayout>
      <Toaster richColors position="top-right" />
    </>
  );
}

