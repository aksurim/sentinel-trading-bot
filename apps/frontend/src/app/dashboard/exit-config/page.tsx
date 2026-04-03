'use client';

/**
 * app/dashboard/exit-config/page.tsx
 *
 * Página do dashboard para gerenciar configurações de saída
 */

export const dynamic = 'force-dynamic';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';


export default function ExitConfigPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
      return;
    }

    if (status === 'authenticated') {
      router.replace('/dashboard/strategies');
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-cyan-400 animate-pulse">Carregando sessão...</div>
      </div>
    );
  }

  if (!session || status !== 'authenticated') {
    return null;
  }

  return (
    <div className="flex items-center justify-center h-64">
      <div className="text-cyan-400 animate-pulse">Redirecionando para Estratégias...</div>
    </div>
  );
}




