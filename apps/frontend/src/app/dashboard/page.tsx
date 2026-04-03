'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { BtcPriceChart } from '@/components/charts/BtcPriceChart';
import { LatencyPanel } from '@/components/dashboard/LatencyPanel';
import { ActivePositions } from '@/components/dashboard/ActivePositions';
import { MarketOrderbookCard } from '@/components/dashboard/MarketOrderbookCard';
import { SignalFeed } from '@/components/dashboard/SignalFeed';
import { LogTerminal } from '@/components/terminal/LogTerminal';
import { TradeSignalCard } from '@/components/dashboard/TradeSignalCard';

/**
 * Dashboard Overview Page (/dashboard)
 * 
 * FASE 6.2 — Página Overview — Cockpit Operacional
 * 
 * Grid 3 Colunas:
 * - Coluna 1 (40%): BtcPriceChart + LatencyPanel
 * - Coluna 2 (35%): ActivePositions + SignalFeed
 * - Coluna 3 (25%): LogTerminal
 * 
 * O operador consegue responder 6 perguntas críticas em < 10 segundos:
 * 1. O bot está funcionando? (TopBar + LogTerminal)
 * 2. Tenho posições abertas? (ActivePositions)
 * 3. O lag está viável? (LatencyPanel)
 * 4. Qual foi o último sinal? (SignalFeed)
 * 5. Houve erros? (LogTerminal filtrado)
 * 6. Quanto ganhei/perdi? (StatusBar)
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.2 Overview (Coluna principal da dashboard)
 * - Status: ✅ Grid integrado com 5 componentes
 */
export default function DashboardPage() {
  const { status } = useSession();
  const router = useRouter();

  // Redirecionar se não autenticado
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
          <p className="text-slate-400">Carregando dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-4">
      <div className="rounded border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs text-slate-300">
        Cockpit operacional: mercado (book/latencia/BTC), execucao (sinal/posicoes) e observabilidade (logs/sinais).
      </div>

      {/* Grid 3 Colunas - Overview Principal */}
      <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
        {/* COLUNA 1: Contexto de mercado */}
        <div className="col-span-12 lg:col-span-5 flex flex-col gap-4 min-h-0">
          <div className="rounded border border-cyan-700/50 bg-cyan-900/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-cyan-300">
            MERCADO
          </div>
          <div className="min-h-[180px]">
            <MarketOrderbookCard />
          </div>
          <div className="flex-[1] min-h-[320px] lg:min-h-[360px] xl:min-h-[380px] 2xl:min-h-[420px]">
            <LatencyPanel />
          </div>
          <div className="flex-[0.75] min-h-[220px] lg:min-h-[240px] xl:min-h-[260px] 2xl:min-h-[280px]">
            <BtcPriceChart />
          </div>
        </div>

        {/* COLUNA 2: Operacao */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-4 min-h-0">
          <div className="rounded border border-lime-700/50 bg-lime-900/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-lime-300">
            OPERACAO
          </div>
          <div className="min-h-[160px]">
            <TradeSignalCard />
          </div>
          <div className="flex-1 min-h-[260px] overflow-auto">
            <ActivePositions />
          </div>
          <div className="flex-1 min-h-[220px] overflow-auto">
            <SignalFeed />
          </div>
        </div>

        {/* COLUNA 3: Observabilidade */}
        <div className="col-span-12 lg:col-span-3 min-h-0 flex flex-col gap-4">
          <div className="rounded border border-violet-700/50 bg-violet-900/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-violet-300">
            OBSERVABILIDADE
          </div>
          <div className="flex-1 min-h-[320px]">
            <LogTerminal />
          </div>
        </div>
      </div>
    </div>
  );
}

