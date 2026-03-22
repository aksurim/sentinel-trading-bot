'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);

    const result = await signIn('credentials', {
      username: username.trim(),
      password: password.trim(),
      redirect: false,
    });

    if (result?.error) {
      setFeedback('Credenciais invalidas.');
      setIsSubmitting(false);
      return;
    }

    router.push('/dashboard');
    setIsSubmitting(false);
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top,_#0f2030_0%,_#050a0f_50%,_#02060a_100%)] px-6 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,212,255,0.08)_1px,transparent_1px)] bg-[size:100%_36px]" />

      <section className="relative z-10 w-full max-w-sm rounded-2xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)]/95 p-7 shadow-[0_0_30px_rgba(0,212,255,0.25)] backdrop-blur">
        <header className="mb-6 space-y-2 text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--text-secondary)]">Sentinel Trading Bot</p>
          <h1 className="text-3xl font-semibold tracking-[0.22em] text-[color:var(--accent-cyan)] [text-shadow:0_0_12px_rgba(0,212,255,0.75)]">
            SENTINEL
          </h1>
          <p className="text-sm text-[color:var(--text-secondary)]">Acesse com usuario e senha da dashboard.</p>
        </header>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <label htmlFor="username" className="text-sm font-medium text-[color:var(--text-primary)]">
              Usuario
            </label>
            <input
              id="username"
              type="text"
              className="w-full rounded-md border border-[color:var(--border)] bg-[color:var(--bg-tertiary)] px-3 py-2 text-sm text-[color:var(--text-primary)] outline-none ring-offset-background transition focus-visible:border-[color:var(--accent-cyan)] focus-visible:ring-2 focus-visible:ring-cyan-400/40"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium text-[color:var(--text-primary)]">
              Senha
            </label>
            <input
              id="password"
              type="password"
              className="w-full rounded-md border border-[color:var(--border)] bg-[color:var(--bg-tertiary)] px-3 py-2 text-sm text-[color:var(--text-primary)] outline-none ring-offset-background transition focus-visible:border-[color:var(--accent-cyan)] focus-visible:ring-2 focus-visible:ring-cyan-400/40"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-md bg-[color:var(--accent-green)] px-3 py-2 text-sm font-semibold text-slate-950 shadow-[0_0_14px_rgba(0,255,136,0.45)] transition hover:brightness-110 disabled:opacity-60"
          >
            {isSubmitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        {feedback ? (
          <p className="mt-4 text-center text-sm text-[color:var(--accent-amber)]">{feedback}</p>
        ) : null}
      </section>
    </main>
  );
}

