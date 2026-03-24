'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';

/**
 * Dashboard Overview Page
 * Página principal da dashboard com 5 componentes em grid 3 colunas:
 * - Col 1 (40%): BtcPriceChart + LatencyPanel
 * - Col 2 (35%): ActivePositions + SignalFeed
 * - Col 3 (25%): LogTerminal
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
      {/* Seção de teste: Layout funcional */}
      <div className="text-center py-8">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-green-400 to-cyan-400 bg-clip-text text-transparent mb-2">
          SENTINEL DASHBOARD
        </h1>
        <p className="text-slate-400 mb-6">Fase 6: Overview — Componentes em Desenvolvimento</p>

        {/* Grid 3 colunas (será preenchido com componentes reais) */}
        <div className="grid grid-cols-12 gap-4 mt-8">
          {/* Coluna 1: BtcPriceChart + LatencyPanel (40%) */}
          <div className="col-span-12 lg:col-span-5 flex flex-col gap-4">
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 h-96 flex items-center justify-center">
              <div className="text-slate-500">
                <p className="text-sm">📊 BtcPriceChart</p>
                <p className="text-xs text-slate-600">TradingView Lightweight Charts — Em breve</p>
              </div>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 h-auto min-h-48 flex items-center justify-center">
              <div className="text-slate-500">
                <p className="text-sm">📡 LatencyPanel</p>
                <p className="text-xs text-slate-600">Monitoramento de Latência — Em breve</p>
              </div>
            </div>
          </div>

          {/* Coluna 2: ActivePositions + SignalFeed (35%) */}
          <div className="col-span-12 lg:col-span-4 flex flex-col gap-4">
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 h-56 flex items-center justify-center">
              <div className="text-slate-500">
                <p className="text-sm">📈 ActivePositions</p>
                <p className="text-xs text-slate-600">Posições Abertas — Em breve</p>
              </div>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 h-56 flex items-center justify-center">
              <div className="text-slate-500">
                <p className="text-sm">⚡ SignalFeed</p>
                <p className="text-xs text-slate-600">Feed de Sinais — Em breve</p>
              </div>
            </div>
          </div>

          {/* Coluna 3: LogTerminal (25%) */}
          <div className="col-span-12 lg:col-span-3">
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 h-96 md:h-[544px] flex items-center justify-center">
              <div className="text-slate-500">
                <p className="text-sm">📝 LogTerminal</p>
                <p className="text-xs text-slate-600">Terminal de Logs — Em breve</p>
              </div>
            </div>
          </div>
        </div>

        {/* Nota sobre sessão */}
        <div className="mt-8 p-4 bg-slate-800 border border-slate-700 rounded-lg">
          <p className="text-sm text-slate-400">
            Sessão autenticada: <span className="text-green-400">{session?.user?.email}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

