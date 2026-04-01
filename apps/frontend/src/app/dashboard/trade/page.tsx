'use client';

import { useDashboardContextStore } from '@/store/dashboardContextStore';
import { SignalFeed } from '@/components/dashboard/SignalFeed';
import { LatencyPanel } from '@/components/dashboard/LatencyPanel';
import { MarketOrderbookCard } from '@/components/dashboard/MarketOrderbookCard';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

export default function TradePage() {
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);

  if (!selectedAccountId) {
    return (
      <div className="rounded border border-slate-700 bg-slate-900/70 p-4 text-sm text-slate-400">
        Selecione uma conta para visualizar o Cockpit de Trade.
      </div>
    );
  }

  return (
    <div className="w-full h-full">
      {/* LAYOUT 3-COLUNAS: Signal Card + Orderbooks + Cockpit Operacional */}
      <div className="grid grid-cols-12 gap-4">

        {/* COLUNA 1 (30%): Signal Card */}
        <div className="col-span-12 lg:col-span-4">
          <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
            <h2 className="mb-3 text-lg font-semibold text-cyan-300">
              📡 Sinais em Tempo Real
            </h2>
            <div className="space-y-1">
              <SignalFeed />
            </div>
          </div>
        </div>

        {/* COLUNA 2 (25%): Orderbooks + Latência */}
        <div className="col-span-12 lg:col-span-3 space-y-4">
          {/* Orderbook Card */}
          <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
            <h3 className="mb-3 text-sm font-semibold text-amber-300">
              📊 Orderbook (Bid | Mid | Ask)
            </h3>
            <div className="text-xs text-slate-400">
              <MarketOrderbookCard />
            </div>
            <p className="mt-2 text-[10px] text-slate-500 italic">
              💡 Melhorias futuras planejadas para este painel
            </p>
          </div>

          {/* Latência Panel */}
          <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
            <h3 className="mb-3 text-sm font-semibold text-emerald-300">
              ⚡ Latência
            </h3>
            <LatencyPanel />
          </div>
        </div>

        {/* COLUNA 3 (45%): Cockpit Operacional */}
        <div className="col-span-12 lg:col-span-5">
          <div className="rounded border border-slate-700 bg-slate-900/70 p-4 h-full">
            <h2 className="mb-3 text-lg font-semibold text-lime-300">
              🎯 Cockpit Operacional
            </h2>
            <div className="space-y-4">
              {/* Placeholder para Cockpit - 6.7.4 */}
              <div className="rounded border border-slate-600 bg-slate-950 p-4 text-center text-slate-400">
                <p className="text-sm">Cockpit Operacional</p>
                <p className="text-xs text-slate-500 mt-2">
                  (Decisões BUY/SELL, UP/DOWN, Win Rate, PnL, Sons de alerta)
                </p>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

