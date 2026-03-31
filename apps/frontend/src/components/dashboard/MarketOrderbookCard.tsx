'use client';

import { useEffect, useMemo, useState } from 'react';
import { useStrategyConfig } from '@/hooks/useStrategyConfig';
import { useMarketOrderbookStore } from '@/store/marketOrderbookStore';
import { useDashboardContextStore } from '@/store/dashboardContextStore';

const ORDERBOOK_STALE_MS = 5000;
const MARKET_TRANSITION_HOLD_MS = 1200;
const STRATEGY_ID = 'btc5min';
const MARKET_KEY = 'btc-updown-5m';

export function MarketOrderbookCard() {
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);
  const entriesByTokenId = useMarketOrderbookStore((state) => state.entriesByTokenId);
  const transitionsByScope = useMarketOrderbookStore((state) => state.transitionsByScope);

  const { config, isLoading } = useStrategyConfig({
    accountId: selectedAccountId ?? '',
    strategyId: STRATEGY_ID,
    marketKey: MARKET_KEY,
  });

  const entries = useMemo(() => {
    return Object.values(entriesByTokenId)
      .filter((entry) => entry.strategyId === STRATEGY_ID && entry.marketKey === MARKET_KEY && entry.isActive)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 6);
  }, [entriesByTokenId]);

  const now = Date.now();
  const hasStaleEntry = entries.some((entry) => now - entry.updatedAt > ORDERBOOK_STALE_MS);
  const newestEntry = entries[0] ?? null;
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const transitionScopeKey = `${STRATEGY_ID}:${MARKET_KEY}`;
  const transition = transitionsByScope[transitionScopeKey] ?? null;

  const isUpdatingMarket = Boolean(transition)
    && (transition.firstLiveAt === null || nowMs - transition.firstLiveAt < MARKET_TRANSITION_HOLD_MS);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const formatEtDateTime = (isoValue: string | null): string => {
    if (!isoValue) {
      return '--';
    }

    const parsed = Date.parse(isoValue);
    if (!Number.isFinite(parsed)) {
      return '--';
    }

    return new Date(parsed).toLocaleTimeString('pt-BR', {
      timeZone: 'America/New_York',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const formatCountdown = (seconds: number): string => {
    const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    const minutes = Math.floor(safeSeconds / 60)
      .toString()
      .padStart(2, '0');
    const restSeconds = (safeSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${restSeconds}`;
  };

  const formatUsd = (value: number | null): string => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return '--';
    }

    return `$${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDelta = (value: number | null): string => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return '--';
    }

    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatCaptureTime = (epochMs: number | null): string => {
    if (typeof epochMs !== 'number' || !Number.isFinite(epochMs)) {
      return '--';
    }

    return new Date(epochMs).toLocaleTimeString('pt-BR', {
      timeZone: 'America/New_York',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  };

  const computeRealtimeSecondsRemaining = (): number => {
    if (!newestEntry?.marketEndAt) {
      return newestEntry?.secondsRemaining ?? 0;
    }

    const endAtMs = Date.parse(newestEntry.marketEndAt);
    if (!Number.isFinite(endAtMs)) {
      return newestEntry.secondsRemaining;
    }

    return Math.max(0, Math.floor((endAtMs - nowMs) / 1000));
  };

  const getNormalizedWindow = (): { startAt: string | null; endAt: string | null } => {
    if (!newestEntry) {
      return { startAt: null, endAt: null };
    }

    const startAtMs = newestEntry.marketStartAt ? Date.parse(newestEntry.marketStartAt) : Number.NaN;
    const endAtMs = newestEntry.marketEndAt ? Date.parse(newestEntry.marketEndAt) : Number.NaN;

    if (!Number.isFinite(endAtMs)) {
      return { startAt: null, endAt: newestEntry.marketEndAt };
    }

    if (!Number.isFinite(startAtMs) || startAtMs >= endAtMs) {
      return {
        startAt: new Date(endAtMs - 5 * 60 * 1000).toISOString(),
        endAt: newestEntry.marketEndAt,
      };
    }

    return {
      startAt: newestEntry.marketStartAt,
      endAt: newestEntry.marketEndAt,
    };
  };

  const normalizedWindow = getNormalizedWindow();
  const isRollingOver = Boolean(newestEntry) && computeRealtimeSecondsRemaining() <= 0;

  if (!selectedAccountId) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="rounded border border-slate-700 bg-slate-900/70 p-4 text-xs text-slate-500">
        Carregando configuração de estratégia para exibir orderbook...
      </div>
    );
  }

  if (!config?.isEnabled) {
    return (
      <div className="rounded border border-slate-700 bg-slate-900/70 p-4 text-xs text-slate-500">
        Orderbook oculto: mercado `{MARKET_KEY}` desativado em Estratégias.
      </div>
    );
  }

  return (
    <div className="rounded border border-slate-700 bg-slate-900/70 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-cyan-300">ORDERBOOK POLYMARKET</h3>
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span>{MARKET_KEY}</span>
          <span>source: polymarket:ws</span>
          {isUpdatingMarket ? <span className="text-cyan-300">ATUALIZANDO</span> : null}
          {hasStaleEntry && !isUpdatingMarket ? <span className="text-amber-300">STALE</span> : null}
        </div>
      </div>

      {newestEntry && (
        <div className="mb-3 rounded border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300">
          <div className="flex items-center justify-between">
            <span>Janela ET: {formatEtDateTime(normalizedWindow.startAt)} - {formatEtDateTime(normalizedWindow.endAt)}</span>
            <span className="font-mono text-cyan-300">{formatCountdown(computeRealtimeSecondsRemaining())}</span>
          </div>
          {isUpdatingMarket ? (
            <div className="mt-1 text-cyan-300">Atualizando mercado... aguardando book vivo.</div>
          ) : null}
          {isRollingOver && !isUpdatingMarket ? (
            <div className="mt-1 text-amber-300">ROLLING OVER: aguardando próximo contrato...</div>
          ) : null}
          <div className="mt-1 text-slate-400">
            marketId: {newestEntry.marketId.slice(0, 12)}...
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 text-[11px] lg:grid-cols-2">
            <div className="rounded border border-slate-800 bg-slate-900/60 px-2 py-1.5">
              <div className="mb-1 font-semibold text-cyan-300">Polymarket</div>
              <div className="text-slate-300">Current: <span className="font-mono">{formatUsd(newestEntry.currentPricePolymarket)}</span></div>
              <div className="text-slate-300">Beat: <span className="font-mono">{formatUsd(newestEntry.priceToBeatPolymarket)}</span></div>
              <div className="text-slate-300">Delta: <span className={`font-mono ${typeof newestEntry.deltaPolymarket === 'number' && newestEntry.deltaPolymarket >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{formatDelta(newestEntry.deltaPolymarket)}</span></div>
              <div className="text-slate-500">Capturado: {formatCaptureTime(newestEntry.capturedAtPolymarket)} ET</div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-900/60 px-2 py-1.5">
              <div className="mb-1 font-semibold text-amber-300">Binance</div>
              <div className="text-slate-300">Current: <span className="font-mono">{formatUsd(newestEntry.currentPriceBinance)}</span></div>
              <div className="text-slate-300">Beat: <span className="font-mono">{formatUsd(newestEntry.priceToBeatBinance)}</span></div>
              <div className="text-slate-300">Delta: <span className={`font-mono ${typeof newestEntry.deltaBinance === 'number' && newestEntry.deltaBinance >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{formatDelta(newestEntry.deltaBinance)}</span></div>
              <div className="text-slate-500">Capturado: {formatCaptureTime(newestEntry.capturedAtBinance)} ET</div>
            </div>
          </div>
          <div className="mt-2 text-[11px]">
            {newestEntry.isWindowReady ? (
              <span className="text-emerald-300">Janela pronta para operar.</span>
            ) : (
              <span className="text-amber-300">
                {newestEntry.blockedReason === 'AGUARDANDO_NOVA_JANELA'
                  ? 'Aguardando próxima janela para operar.'
                  : 'Aguardando captura de metas da janela.'}
              </span>
            )}
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="text-xs text-slate-500">
          {isUpdatingMarket
            ? 'Atualizando mercado... aguardando snapshots do novo contrato.'
            : 'Aguardando snapshots de book do mercado ativo...'}
        </p>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => {
            const isStale = now - entry.updatedAt > ORDERBOOK_STALE_MS;

            return (
              <div
                key={entry.tokenId}
                className="grid grid-cols-5 gap-2 rounded border border-slate-800 bg-slate-950/80 px-2 py-2 text-xs"
              >
                <div className="col-span-2 truncate font-mono text-slate-300" title={entry.tokenId}>
                  {entry.tokenId.slice(0, 10)}...
                </div>
                <div className="font-mono text-emerald-300">bid {entry.bestBid.toFixed(4)}</div>
                <div className="font-mono text-rose-300">ask {entry.bestAsk.toFixed(4)}</div>
                <div className="font-mono text-cyan-300">mid {entry.midpoint.toFixed(4)}</div>
                <div className="col-span-5 text-[10px] text-slate-500">
                  spread {entry.spread.toFixed(4)} | {new Date(entry.updatedAt).toLocaleTimeString('pt-BR')}
                  {isStale && !isUpdatingMarket ? ' | STALE' : ''}
                </div>
                <div className="col-span-5 mt-1 text-[10px] text-slate-400">
                  pressao top5: bid {entry.bidDepthTop5.toFixed(2)} x ask {entry.askDepthTop5.toFixed(2)}
                  {' | '}imbalance {entry.imbalancePct.toFixed(1)}%
                </div>
                <div className="col-span-5 h-1 rounded bg-slate-800">
                  <div
                    className={`h-full rounded ${entry.imbalancePct >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.min(100, Math.abs(entry.imbalancePct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

