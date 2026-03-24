'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { SignalsHistoryTable } from '@/components/dashboard/SignalsHistoryTable';

/**
 * Página: /dashboard/signals
 * 
 * FASE 6.4 — Página Secundária: Histórico de Sinais ✅
 * 
 * Features:
 * - Tabela com filtros (status, período)
 * - Gráfico de pizza com distribuição
 * - Taxa de conversão sinais → trades
 * - Linha expandível para detalhes
 * - Confiança visual com barra de progresso
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: ✅ Página integrada
 */

export default function SignalsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-green-400 mx-auto mb-4"></div>
          <p className="text-slate-400">Carregando sinais...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-6 overflow-y-auto p-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-100 mb-2">⚡ HISTÓRICO DE SINAIS</h1>
        <p className="text-slate-400">Análise de todos os sinais gerados com distribuição, taxa de conversão e detalhes</p>
      </div>

      {/* Conteúdo */}
      <SignalsHistoryTable />
    </div>
  );
}

