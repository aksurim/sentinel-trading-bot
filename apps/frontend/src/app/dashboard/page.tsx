import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '../api/auth/[...nextauth]/route';

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect('/login');
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[color:var(--bg-primary)] text-[color:var(--text-primary)]">
      <section className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] px-6 py-4 text-center">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="mt-2 text-sm text-[color:var(--text-secondary)]">
          Acesso autenticado validado com sucesso.
        </p>
      </section>
    </main>
  );
}

