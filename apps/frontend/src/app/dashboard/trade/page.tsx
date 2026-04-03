'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useDashboardContextStore } from '@/store/dashboardContextStore';
import { MarketOrderbookCard } from '@/components/dashboard/MarketOrderbookCard';
import { TradeSignalCard } from '@/components/dashboard/TradeSignalCard';
import { useSimulator } from '@/hooks/useSimulator';
import { useMarketOrderbookStore } from '@/store/marketOrderbookStore';
import { useLatencyStore } from '@/store/latencyStore';
import { useSession } from 'next-auth/react';
import { READINESS_REQUIRED_AMOUNT } from '@/lib/constants/trading';
import { useTradeAudioStore } from '@/store/tradeAudioStore';
import { playTradeAudio } from '@/lib/trade-audio';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

type OperationMode = 'SIMULADO' | 'REAL';

interface ExecutorModeView {
  mode: OperationMode;
  dryRun: boolean;
  realModeUnlocked: boolean;
  modeSwitchEnabled: boolean;
}

interface TradingReadinessView {
  status: 'PRONTA_PARA_OPERAR' | 'SALDO_INSUFICIENTE' | 'CREDENCIAL_INVALIDA';
  reason?: string;
  balance?: string;
  allowance?: string;
}

export default function TradePage() {
  const { data: session } = useSession();
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);
  const backendToken = session?.backendToken;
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
  const [executorMode, setExecutorMode] = useState<ExecutorModeView | null>(null);
  const [buyReadiness, setBuyReadiness] = useState<TradingReadinessView | null>(null);
  const [sellReadiness, setSellReadiness] = useState<TradingReadinessView | null>(null);
  const [isReadinessLoading, setIsReadinessLoading] = useState<boolean>(false);
  const [readinessError, setReadinessError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const tradeAudioVolumePercent = useTradeAudioStore((state) => state.volumePercent);
  const tradeAudioMuted = useTradeAudioStore((state) => state.muted);
  const hydrateTradeAudio = useTradeAudioStore((state) => state.hydrate);
  const lastPlayedTradeIdRef = useRef<string | null>(null);
  const audioPrimedRef = useRef<boolean>(false);

  const formatUsd = (value: number): string => {
    return `${value >= 0 ? '+' : ''}$${value.toFixed(2)}`;
  };

  const formatCents = (mid: number | null | undefined): string => {
    if (typeof mid !== 'number' || !Number.isFinite(mid)) {
      return '--';
    }

    return `${Math.floor(mid * 100)}¢`;
  };

  const formatUsdcBaseUnits = (value: string | undefined): string => {
    if (!value || !/^\d+$/.test(value)) {
      return '--';
    }

    const amount = Number(value) / 1_000_000;
    if (!Number.isFinite(amount)) {
      return '--';
    }

    return `$${amount.toFixed(2)}`;
  };

  const getReadinessColor = (status: TradingReadinessView['status'] | null): string => {
    if (status === 'PRONTA_PARA_OPERAR') return 'text-emerald-300';
    if (status === 'SALDO_INSUFICIENTE') return 'text-amber-300';
    if (status === 'CREDENCIAL_INVALIDA') return 'text-rose-300';
    return 'text-slate-300';
  };

  const getReadinessLabel = (status: TradingReadinessView['status'] | null): string => {
    if (status === 'PRONTA_PARA_OPERAR') return 'PRONTA_PARA OPERAR';
    if (status === 'SALDO_INSUFICIENTE') return 'SALDO INSUFICIENTE';
    if (status === 'CREDENCIAL_INVALIDA') return 'CREDENCIAL INVALIDA';
    return '--';
  };

  const activeEntries = Object.values(entriesByTokenId)
    .filter((entry) => entry.strategyId === 'btc5min' && entry.marketKey === 'btc-updown-5m' && entry.isActive)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const upEntry = activeEntries.find((entry) => entry.outcomeSide === 'UP') ?? null;
  const downEntry = activeEntries.find((entry) => entry.outcomeSide === 'DOWN') ?? null;

  const marketDataFreshness = useMemo(() => {
    if (activeEntries.length === 0) {
      return { label: 'DEGRADED', color: 'text-rose-300', ageMs: Number.POSITIVE_INFINITY };
    }

    const latestUpdatedAt = activeEntries.reduce((max, entry) => Math.max(max, entry.updatedAt), 0);
    const ageMs = Math.max(0, nowMs - latestUpdatedAt);
    if (ageMs < 5_000) {
      return { label: 'LIVE', color: 'text-emerald-300', ageMs };
    }
    if (ageMs < 20_000) {
      return { label: 'STALE', color: 'text-amber-300', ageMs };
    }

    return { label: 'DEGRADED', color: 'text-rose-300', ageMs };
  }, [activeEntries, nowMs]);

  const estimatedEquityUsdc = useMemo(() => {
    if (!simulator.summary) {
      return null;
    }

    if (!simulator.summary.openPosition) {
      return simulator.summary.balanceUsdc;
    }

    const openPosition = simulator.summary.openPosition;
    const liveTokenEntry = entriesByTokenId[openPosition.tokenId];
    const markPrice =
      liveTokenEntry && Number.isFinite(liveTokenEntry.midpoint)
        ? liveTokenEntry.midpoint
        : openPosition.entryPrice;

    if (!Number.isFinite(markPrice) || markPrice <= 0) {
      return simulator.summary.balanceUsdc;
    }

    const unrealizedPnlUsdc = openPosition.stakeUsdc * (markPrice - openPosition.entryPrice);
    const markedPositionUsdc = Math.max(0, openPosition.stakeUsdc + unrealizedPnlUsdc);
    return simulator.summary.balanceUsdc + markedPositionUsdc;
  }, [entriesByTokenId, simulator.summary]);

  useEffect(() => {
    hydrateTradeAudio();
  }, [hydrateTradeAudio]);

  useEffect(() => {
    if (!latestTrade) {
      return;
    }

    if (!audioPrimedRef.current) {
      audioPrimedRef.current = true;
      lastPlayedTradeIdRef.current = latestTrade.id;
      return;
    }

    if (lastPlayedTradeIdRef.current === latestTrade.id) {
      return;
    }

    lastPlayedTradeIdRef.current = latestTrade.id;
    const audioOptions = {
      muted: tradeAudioMuted,
      volumePercent: tradeAudioVolumePercent,
    };

    const playByTrade = async (): Promise<void> => {
      if (latestTrade.side === 'BUY') {
        await playTradeAudio('BUY', audioOptions);
        return;
      }

      await playTradeAudio('SELL', audioOptions);

      if (typeof latestTrade.netPnlUsdc === 'number') {
        await new Promise((resolve) => setTimeout(resolve, 120));
        await playTradeAudio(latestTrade.netPnlUsdc >= 0 ? 'WIN' : 'LOSS', audioOptions);
      }
    };

    void playByTrade();
  }, [latestTrade, tradeAudioMuted, tradeAudioVolumePercent]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const loadRealModeReadiness = async () => {
      if (!backendToken || !selectedAccountId) {
        setExecutorMode(null);
        setBuyReadiness(null);
        setSellReadiness(null);
        setReadinessError(null);
        return;
      }

      setIsReadinessLoading(true);
      try {
        const modeResponse = await fetch(`${BACKEND_URL}/executor/mode`, {
          headers: {
            Authorization: `Bearer ${backendToken}`,
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        });

        if (modeResponse.ok) {
          const modePayload = (await modeResponse.json()) as ExecutorModeView & { success?: boolean };
          if (modePayload.mode === 'REAL' || modePayload.mode === 'SIMULADO') {
            setExecutorMode({
              mode: modePayload.mode,
              dryRun: modePayload.dryRun === true,
              realModeUnlocked: modePayload.realModeUnlocked === true,
              modeSwitchEnabled: modePayload.modeSwitchEnabled !== false,
            });
          }
        }

        const buyResponse = await fetch(`${BACKEND_URL}/accounts/${selectedAccountId}/trading-readiness`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${backendToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            side: 'BUY',
            requiredAmount: READINESS_REQUIRED_AMOUNT,
          }),
        });

        if (buyResponse.ok) {
          const payload = (await buyResponse.json()) as TradingReadinessView;
          setBuyReadiness(payload);
        }

        const sellTokenId = upEntry?.tokenId ?? downEntry?.tokenId ?? null;
        if (sellTokenId) {
          const sellResponse = await fetch(`${BACKEND_URL}/accounts/${selectedAccountId}/trading-readiness`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${backendToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              side: 'SELL',
              requiredAmount: READINESS_REQUIRED_AMOUNT,
              tokenId: sellTokenId,
            }),
          });

          if (sellResponse.ok) {
            const payload = (await sellResponse.json()) as TradingReadinessView;
            setSellReadiness(payload);
          }
        } else {
          setSellReadiness(null);
        }

        setReadinessError(null);
      } catch {
        setReadinessError('Falha ao carregar prontidao operacional de modo REAL.');
      } finally {
        setIsReadinessLoading(false);
      }
    };

    void loadRealModeReadiness();
    const refreshTimer = setInterval(() => {
      void loadRealModeReadiness();
    }, 10_000);

    return () => clearInterval(refreshTimer);
  }, [backendToken, downEntry?.tokenId, selectedAccountId, upEntry?.tokenId]);

  if (!selectedAccountId) {
    return (
      <div className="rounded border border-slate-700 bg-slate-900/70 p-4 text-sm text-slate-400">
        Selecione uma conta para visualizar o Cockpit de Trade.
      </div>
    );
  }

  return (
    <div className="w-full h-full">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div
          className={`rounded border px-2 py-1 text-[11px] font-bold tracking-wide ${
            executorMode?.mode === 'REAL'
              ? 'border-red-500/60 bg-red-500/15 text-red-300'
              : 'border-amber-500/60 bg-amber-500/15 text-amber-300'
          }`}
        >
          {executorMode?.mode === 'REAL' ? 'CAPITAL REAL' : 'MODO SIMULADO'}
        </div>
        <div
          className={`rounded border px-2 py-1 text-[11px] font-bold tracking-wide ${
            simulator.summary?.enabled
              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
              : 'border-slate-600 bg-slate-800/70 text-slate-300'
          }`}
        >
          BOT {simulator.summary?.enabled ? 'LIGADO' : 'DESLIGADO'}
        </div>
      </div>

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

            <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
              <h2 className="mb-3 text-lg font-semibold text-violet-300">Modo REAL (Pronto)</h2>
              <div className="space-y-2 text-xs text-slate-300">
                <p>
                  Modo operacional: <span className={executorMode?.mode === 'REAL' ? 'text-rose-300 font-semibold' : 'text-emerald-300 font-semibold'}>{executorMode?.mode ?? '--'}</span>
                </p>
                <p>
                  Gate REAL: <span className={executorMode?.realModeUnlocked ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>{executorMode?.realModeUnlocked ? 'LIBERADO' : 'BLOQUEADO'}</span>
                </p>
                <p>
                  Switch de modo: <span className={executorMode?.modeSwitchEnabled ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>{executorMode?.modeSwitchEnabled ? 'ATIVO' : 'DESABILITADO'}</span>
                </p>
                <p>
                  Dados de mercado: <span className={`${marketDataFreshness.color} font-semibold`}>{marketDataFreshness.label}</span>
                  {Number.isFinite(marketDataFreshness.ageMs) ? ` (${Math.round(marketDataFreshness.ageMs / 1000)}s)` : ''}
                </p>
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
            <div className="mb-3 rounded border border-cyan-700/60 bg-cyan-900/10 px-3 py-2 text-[11px] text-cyan-200">
              SIMULADOR = metricas de BUY/SELL e PnL local. CONTA REAL = apenas preflight de prontidao (saldo/allowance).
            </div>
            <div className="space-y-4">
              <div className="rounded border border-emerald-700/40 bg-emerald-900/10 px-3 py-1 text-[10px] font-semibold tracking-wide text-emerald-300">
                SIMULADOR (DRY RUN)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                  <p className="text-[11px] text-slate-400">Saldo em Caixa</p>
                  <p className="text-base font-bold text-amber-300">
                    ${simulator.summary?.balanceUsdc.toFixed(2) ?? '--'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Equity estimado: {typeof estimatedEquityUsdc === 'number' ? `$${estimatedEquityUsdc.toFixed(2)}` : '--'}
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

              <div className="rounded border border-cyan-700/40 bg-cyan-900/10 px-3 py-1 text-[10px] font-semibold tracking-wide text-cyan-300">
                CONTA REAL (PREFLIGHT)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                  <p className="mb-1 text-[10px] font-semibold tracking-wide text-cyan-300">OPERACAO REAL</p>
                  <p className="text-[11px] text-slate-400">Prontidão BUY</p>
                  <p className={`text-xs font-bold ${getReadinessColor(buyReadiness?.status ?? null)}`}>
                    {isReadinessLoading ? 'CARREGANDO...' : getReadinessLabel(buyReadiness?.status ?? null)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    saldo {formatUsdcBaseUnits(buyReadiness?.balance)} | allowance {formatUsdcBaseUnits(buyReadiness?.allowance)}
                  </p>
                </div>
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3">
                  <p className="mb-1 text-[10px] font-semibold tracking-wide text-cyan-300">OPERACAO REAL</p>
                  <p className="text-[11px] text-slate-400">Prontidão SELL</p>
                  <p className={`text-xs font-bold ${getReadinessColor(sellReadiness?.status ?? null)}`}>
                    {isReadinessLoading ? 'CARREGANDO...' : getReadinessLabel(sellReadiness?.status ?? null)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    saldo {formatUsdcBaseUnits(sellReadiness?.balance)} | allowance {formatUsdcBaseUnits(sellReadiness?.allowance)}
                  </p>
                </div>
              </div>

              {readinessError ? (
                <div className="rounded border border-amber-700 bg-amber-900/20 p-3 text-xs text-amber-200">
                  {readinessError}
                </div>
              ) : null}

              {buyReadiness?.reason || sellReadiness?.reason ? (
                <div className="rounded border border-slate-700 bg-slate-950/80 p-3 text-xs text-slate-400">
                  <p>BUY: {buyReadiness?.reason ?? '--'}</p>
                  <p>SELL: {sellReadiness?.reason ?? '--'}</p>
                </div>
              ) : null}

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

