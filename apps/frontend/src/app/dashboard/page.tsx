import { auth } from '@/auth';
import { DashboardRealtimePanel } from '@/components/dashboard/DashboardRealtimePanel';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  const backendUrl = process.env.BACKEND_URL || 'http://localhost:4000';
  const backendToken = session.backendToken;

  const headers = {
    Authorization: `Bearer ${backendToken ?? ''}`,
    'Content-Type': 'application/json',
  };

  interface AccountListItem {
    id: string;
    isActive: boolean;
  }

  let accountId: string | undefined;

  try {
    const response = await fetch(`${backendUrl}/accounts`, {
      headers,
      cache: 'no-store',
    });

    if (response.ok) {
      const accounts = (await response.json()) as AccountListItem[];
      accountId = accounts.find((account) => account.isActive)?.id ?? accounts[0]?.id;
    }
  } catch {
    accountId = undefined;
  }

  return (
    <main className="min-h-screen bg-[color:var(--bg-primary)] px-6 py-8 text-[color:var(--text-primary)]">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <header className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] px-6 py-4">
          <h1 className="text-xl font-semibold">Dashboard</h1>
          <p className="mt-2 text-sm text-[color:var(--text-secondary)]">
            Acesso autenticado validado com sucesso.
          </p>
        </header>

        <DashboardRealtimePanel
          backendUrl={backendUrl}
          token={backendToken}
          accountId={accountId}
        />

        {!accountId ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
            Nenhuma conta ativa encontrada para conectar no socket do dashboard.
          </div>
        ) : null}
      </section>
    </main>
  );
}

