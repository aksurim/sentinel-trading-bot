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
  const { data: session, status } = useSession();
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
      {/* Grid 3 Colunas - Overview Principal */}
      <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
        {/* COLUNA 1 (40%): BtcPriceChart + LatencyPanel */}
        <div className="col-span-12 lg:col-span-5 flex flex-col gap-4 min-h-0">
          <div className="flex-[0.85] min-h-[240px] lg:min-h-[260px] xl:min-h-[280px] 2xl:min-h-[300px]">
            <BtcPriceChart />
          </div>
          <div className="flex-[1.15] min-h-[360px] lg:min-h-[400px] xl:min-h-[440px] 2xl:min-h-[480px]">
            <LatencyPanel />
          </div>
        </div>

        {/* COLUNA 2 (35%): ActivePositions + SignalFeed + TradeSignalCard */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-4 min-h-0">
          <div className="min-h-[180px]">
            <MarketOrderbookCard />
          </div>
          <div className="min-h-[160px]">
            <TradeSignalCard />
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <ActivePositions />
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <SignalFeed />
          </div>
        </div>

        {/* COLUNA 3 (25%): LogTerminal */}
        <div className="col-span-12 lg:col-span-3 min-h-0">
          <LogTerminal />
        </div>
      </div>
    </div>
  );
}

