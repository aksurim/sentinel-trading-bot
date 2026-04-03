'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { StrategiesControl } from '@/components/dashboard/StrategiesControl';
import { useAccounts } from '@/hooks/useAccounts';
import { useDashboardContextStore } from '@/store/dashboardContextStore';

/**
 * Página: /dashboard/strategies
 * 
 * FASE 6.4 — Página Secundária: Controle de Estratégias ✅
 * 
 * Features:
 * - Toggle por estratégia/conta
 * - Parâmetros editáveis (sliders e inputs)
 * - Salvamento via API PATCH
 * - Status de sincronização
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: ✅ Página integrada
 */

export default function StrategiesPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { accounts } = useAccounts();
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);

  const selectedAccount = accounts.find((account) => account.id === selectedAccountId);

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
          <p className="text-slate-400">Carregando estratégias...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-6 overflow-y-auto p-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-100 mb-2">⚙️ ESTRATEGIAS (ATIVACAO)</h1>
        <p className="text-slate-400">
          Ative ou pause a estrategia por conta. Parametros de tuning ficam em Settings.
        </p>
      </div>

      {/* Contexto de conta selecionada */}
      <div className="rounded border border-slate-700 bg-slate-900/60 px-4 py-3 text-sm text-slate-300">
        Conta selecionada:{' '}
        <span className="font-semibold text-cyan-300">
          {selectedAccount?.name ?? (selectedAccountId ? `${selectedAccountId.slice(0, 10)}...` : 'nenhuma')}
        </span>
      </div>

      {/* Conteúdo */}
      {selectedAccountId ? (
        <StrategiesControl accountId={selectedAccountId} />
      ) : (
        <div className="rounded border border-amber-700 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          Nenhuma conta selecionada. Selecione uma conta no topo da dashboard para configurar estratégia.
        </div>
      )}

      <div className="rounded border border-slate-700 bg-slate-900/60 px-4 py-3 text-xs text-slate-400">
        Arquitetura vigente: Strategies controla ativacao. Settings concentra tuning de risco/execucao/simulacao.
      </div>
    </div>
  );
}

