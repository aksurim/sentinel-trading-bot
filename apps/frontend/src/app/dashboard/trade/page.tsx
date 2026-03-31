'use client';

import { useDashboardContextStore } from '@/store/dashboardContextStore';
import { useSimulator } from '@/hooks/useSimulator';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

export default function TradePage() {
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);
  const simulator = useSimulator({
    backendUrl: BACKEND_URL,
    accountId: selectedAccountId,
    pollMs: 2500,
  });

  if (!selectedAccountId) {
    return (
      <div className="rounded border border-slate-700 bg-slate-900/70 p-4 text-sm text-slate-400">
        Selecione uma conta para visualizar o simulador.
      </div>
    );
  }

  const summary = simulator.summary;

  return (
    <div className="space-y-4">
      <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
        <h2 className="mb-3 text-lg font-semibold text-cyan-300">Simulador de Trade</h2>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Metric label="Carteira Inicial" value={formatUsd(summary?.initialBalanceUsdc ?? 50)} />
          <Metric label="Saldo Atual" value={formatUsd(summary?.balanceUsdc ?? 50)} />
          <Metric label="Aposta Máxima" value={formatUsd(summary?.maxStakeUsdc ?? 2)} />
          <Metric label="PnL Realizado" value={formatSignedUsd(summary?.realizedPnlUsdc ?? 0)} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span className={`rounded px-2 py-1 font-medium ${summary?.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>
            {summary?.enabled ? 'BOT LIGADO (SIMULADOR)' : 'BOT DESLIGADO'}
          </span>
          <span className="text-slate-400">Trades: {summary?.totalTrades ?? 0}</span>
          <span className="text-slate-400">Compras: {summary?.buyCount ?? 0}</span>
          <span className="text-slate-400">Vendas: {summary?.sellCount ?? 0}</span>
          <button
            type="button"
            onClick={() => {
              void simulator.resetSimulator();
            }}
            className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={simulator.loading}
            title="Reseta carteira simulada para o valor inicial e limpa trades da conta selecionada"
          >
            {simulator.loading ? 'Resetando...' : 'Resetar Simulador'}
          </button>
        </div>

        {simulator.error ? (
          <div className="mt-3 rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {simulator.error}
          </div>
        ) : null}
      </div>

      <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-200">Aba Trade (Simulação)</h3>
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400">
                <th className="py-2 pr-2">Hora</th>
                <th className="py-2 pr-2">Direção</th>
                <th className="py-2 pr-2">Lado</th>
                <th className="py-2 pr-2">Preço</th>
                <th className="py-2 pr-2">Stake</th>
                <th className="py-2 pr-2">PnL</th>
                <th className="py-2 pr-2">Saldo Após</th>
              </tr>
            </thead>
            <tbody>
              {(summary?.trades ?? []).map((trade) => (
                <tr key={trade.id} className="border-b border-slate-800 text-slate-200">
                  <td className="py-2 pr-2">{new Date(trade.createdAt).toLocaleTimeString('pt-BR')}</td>
                  <td className={`py-2 pr-2 font-semibold ${trade.outcomeSide === 'UP' ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {trade.outcomeSide}
                  </td>
                  <td className={`py-2 pr-2 font-semibold ${trade.side === 'BUY' ? 'text-cyan-300' : 'text-amber-300'}`}>
                    {trade.side}
                  </td>
                  <td className="py-2 pr-2 font-mono">{formatUsd(trade.price)}</td>
                  <td className="py-2 pr-2 font-mono">{formatUsd(trade.stakeUsdc)}</td>
                  <td className={`py-2 pr-2 font-mono ${trade.realizedPnlUsdc !== null && trade.realizedPnlUsdc >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {trade.realizedPnlUsdc === null ? '--' : formatSignedUsd(trade.realizedPnlUsdc)}
                  </td>
                  <td className="py-2 pr-2 font-mono">{formatUsd(trade.balanceAfterUsdc)}</td>
                </tr>
              ))}
              {(summary?.trades ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    Nenhum trade simulado ainda. Ligue o BOT para começar.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Metric(props: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-700 bg-slate-950/70 px-3 py-2">
      <div className="text-[11px] text-slate-500">{props.label}</div>
      <div className="text-sm font-semibold text-slate-100">{props.value}</div>
    </div>
  );
}

function formatUsd(value: number): string {
  const digits = Math.abs(value) < 1 ? 4 : 2;
  return `$${value.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

function formatSignedUsd(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatUsd(value)}`;
}

