'use client';

import { useDashboardContextStore } from '@/store/dashboardContextStore';
import { MarketOrderbookCard } from '@/components/dashboard/MarketOrderbookCard';
import { TradeSignalCard } from '@/components/dashboard/TradeSignalCard';
import { useSimulator } from '@/hooks/useSimulator';
import { useMarketOrderbookStore } from '@/store/marketOrderbookStore';
import { useLatencyStore } from '@/store/latencyStore';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

export default function TradePage() {
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);
  const simulator = useSimulator({
    backendUrl: BACKEND_URL,
    accountId: selectedAccountId,
    pollMs: 1500,
  });

  const latestTrade = simulator.summary?.trades?.[0] ?? null;
  const trades = simulator.summary?.trades ?? [];
  const entriesByTokenId = useMarketOrderbookStore((state) => state.entriesByTokenId);
  const lagCurrentMs = useLatencyStore((state) => state.lagCurrentMs);
  const lagViable = useLatencyStore((state) => state.lagViable);

  const formatUsd = (value: number): string => {
    return `${value >= 0 ? '+' : ''}$${value.toFixed(2)}`;
  };

  const formatCents = (mid: number | null | undefined): string => {
    if (typeof mid !== 'number' || !Number.isFinite(mid)) {
      return '--';
    }

    return `${Math.floor(mid * 100)}¢`;
  };

  const activeEntries = Object.values(entriesByTokenId)
    .filter((entry) => entry.strategyId === 'btc5min' && entry.marketKey === 'btc-updown-5m' && entry.isActive)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const upEntry = activeEntries.find((entry) => entry.outcomeSide === 'UP') ?? null;
  const downEntry = activeEntries.find((entry) => entry.outcomeSide === 'DOWN') ?? null;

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

        {/* COLUNA 1 (30%): Sinais */}
        <div className="col-span-12 lg:col-span-4">
          <div className="space-y-4">
            <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
              <h2 className="mb-3 text-lg font-semibold text-cyan-300">Sinal Atual</h2>
              <TradeSignalCard latestTrade={latestTrade} />
            </div>

            <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
              <h2 className="mb-3 text-lg font-semibold text-cyan-300">Leitura MID</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded bg-emerald-600 px-4 py-3 text-center text-white">
                  <p className="text-sm font-semibold">Para cima</p>
                  <p className="text-xl font-bold">{formatCents(upEntry?.midpoint)}</p>
                </div>
                <div className="rounded bg-rose-600 px-4 py-3 text-center text-white">
                  <p className="text-sm font-semibold">Para baixo</p>
                  <p className="text-xl font-bold">{formatCents(downEntry?.midpoint)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA 2 (25%): Orderbook */}
        <div className="col-span-12 lg:col-span-3 space-y-4">
          <MarketOrderbookCard />
        </div>

        {/* COLUNA 3 (45%): Cockpit Operacional */}
        <div className="col-span-12 lg:col-span-5">
          <div className="rounded border border-slate-700 bg-slate-900/70 p-4 h-full">
            <h2 className="mb-3 text-lg font-semibold text-lime-300">
              🎯 Cockpit Operacional
            </h2>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                  <p className="text-[11px] text-slate-400">Saldo Simulado</p>
                  <p className="text-base font-bold text-amber-300">
                    ${simulator.summary?.balanceUsdc.toFixed(2) ?? '--'}
                  </p>
                </div>
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                  <p className="text-[11px] text-slate-400">PnL Liquido</p>
                  <p className={`text-base font-bold ${(simulator.summary?.netPnlUsdc ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {simulator.summary ? formatUsd(simulator.summary.netPnlUsdc) : '--'}
                  </p>
                </div>
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                  <p className="text-[11px] text-slate-400">Win Rate</p>
                  <p className="text-base font-bold text-cyan-300">
                    {simulator.summary?.winRatePct.toFixed(2) ?? '--'}%
                  </p>
                </div>
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                  <p className="text-[11px] text-slate-400">Posição Aberta</p>
                  <p className="text-base font-bold text-slate-200">
                    {simulator.summary?.openPosition ? 'SIM' : 'NAO'}
                  </p>
                </div>
              </div>

              <div className="text-right text-[11px] text-slate-500">
                lag {lagCurrentMs}ms {lagViable ? '• viavel' : '• aguardando'}
              </div>

              <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                <p className="text-xs text-slate-400">
                  Estado do simulador: <span className={simulator.summary?.enabled ? 'text-emerald-300' : 'text-rose-300'}>{simulator.summary?.enabled ? 'LIGADO' : 'DESLIGADO'}</span>
                </p>
                {simulator.error ? (
                  <p className="mt-1 text-xs text-amber-300">{simulator.error}</p>
                ) : null}
              </div>

              <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                <h3 className="mb-2 text-sm font-semibold text-cyan-300">Registros de Simulação (BUY/SELL/Saldo)</h3>
                <p className="mb-2 text-[11px] text-slate-500">
                  Exibindo {simulator.summary?.displayedTrades ?? trades.length} de {simulator.summary?.totalTrades ?? trades.length} registros.
                </p>
                {trades.length === 0 ? (
                  <p className="text-xs text-slate-500">Nenhum registro de compra/venda ainda.</p>
                ) : (
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full text-xs">
                      <thead className="text-slate-400">
                        <tr>
                          <th className="py-1 text-left">Hora</th>
                          <th className="py-1 text-left">Ação</th>
                          <th className="py-1 text-left">Stake</th>
                          <th className="py-1 text-left">Entry/Exit</th>
                          <th className="py-1 text-left">PnL</th>
                          <th className="py-1 text-left">Saldo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {trades.map((trade) => (
                          <tr key={trade.id} className="border-t border-slate-800 text-slate-200">
                            <td className="py-1">{new Date(trade.createdAt).toLocaleTimeString('pt-BR')}</td>
                            <td className={`py-1 font-semibold ${trade.side === 'BUY' ? 'text-cyan-300' : 'text-lime-300'}`}>
                              {trade.side} {trade.outcomeSide}
                            </td>
                            <td className="py-1">${trade.stakeUsdc.toFixed(2)}</td>
                            <td className="py-1">
                              {formatCents(trade.entryPrice)}
                              {trade.exitPrice !== null ? ` / ${formatCents(trade.exitPrice)}` : ''}
                            </td>
                            <td className={`py-1 ${(trade.netPnlUsdc ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                              {trade.side === 'SELL' && typeof trade.netPnlUsdc === 'number'
                                ? formatUsd(trade.netPnlUsdc)
                                : '--'}
                            </td>
                            <td className="py-1 text-amber-200">${trade.balanceAfterUsdc.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

