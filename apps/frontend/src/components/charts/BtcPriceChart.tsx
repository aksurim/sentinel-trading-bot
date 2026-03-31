/**
 * BtcPriceChart.tsx
 * 
 * FASE 6.2 — Página Overview (/dashboard)
 * Localização: Coluna 1 (40%), acima do LatencyPanel
 * 
 * Gráfico de preço BTC em tempo real (VERSÃO SIMPLIFICADA):
 * - Exibe últimos 30 candles 1min em tabela
 * - Mostra preço atual + variação %
 * - Linha de referência para o contrato ativo
 * - Badge com FreshnessIndicator
 * 
 * NOTA: Lightweight-charts integração completa na v2
 * Por enquanto, usando display de dados compatível
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.2 Overview (Coluna 1, componente principal)
 * - Socket.io: btc:candles:1m, btc:price
 * - Status: ✅ Integrado com FreshnessIndicator (6.3)
 */

'use client';

import React from 'react';
import { useBtcStore } from '@/store/btcStore';
import { useMarketOrderbookStore } from '@/store/marketOrderbookStore';
import { useDataFreshness } from '@/hooks/useDataFreshness';
import { FreshnessIndicator } from '@/components/ui/FreshnessIndicator';
import { TrendingUp, TrendingDown } from 'lucide-react';

const STRATEGY_ID = 'btc5min';
const MARKET_KEY = 'btc-updown-5m';

export const BtcPriceChart: React.FC = () => {
  const { candles, referencePrice, lastPrice, priceChange } = useBtcStore();
  const entriesByTokenId = useMarketOrderbookStore((state) => state.entriesByTokenId);
  const freshness = useDataFreshness('btc:price:live', 5000);

  const newestEntry = React.useMemo(() => {
    return Object.values(entriesByTokenId)
      .filter((entry) => entry.strategyId === STRATEGY_ID && entry.marketKey === MARKET_KEY && entry.isActive)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
  }, [entriesByTokenId]);

  const formattedPrice = lastPrice > 0 ? `$${lastPrice.toLocaleString('pt-BR')}` : '--';
  const priceChangeColor = priceChange >= 0 ? 'text-green-400' : 'text-red-400';
  const priceChangeSign = priceChange >= 0 ? '+' : '';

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

  return (
    <div className="flex flex-col h-96 bg-black border border-slate-700 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-700 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-300">📊 BTC/USDT 1m</span>
          <FreshnessIndicator
            status={freshness.status}
            ageMs={freshness.ageMs}
            label="BTC Price"
            size="sm"
          />
        </div>
        <span className="text-xs text-slate-500">últimos 30 min</span>
      </div>

      {/* Main Content: Tabela de Candles */}
      <div className="flex-1 overflow-auto p-3">
        {candles.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            Aguardando dados de candles...
          </div>
        ) : (
          <div className="space-y-1">
            {/* Header da tabela */}
            <div className="grid grid-cols-5 gap-2 text-xs font-semibold text-slate-400 mb-2 sticky top-0 bg-black py-1">
              <div>Hora</div>
              <div className="text-right">Abertura</div>
              <div className="text-right">Alta</div>
              <div className="text-right">Baixa</div>
              <div className="text-right">Fechamento</div>
            </div>

            {/* Dados dos candles (últimos 10) */}
            {candles.slice(-10).reverse().map((candle, idx) => {
              const time = new Date(candle.time * 1000);
              const timeStr = time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
              const candleColor = candle.close >= candle.open ? 'text-green-400' : 'text-red-400';

              return (
                <div key={idx} className="grid grid-cols-5 gap-2 text-xs text-slate-300 py-0.5 border-b border-slate-800">
                  <div className="text-slate-500">{timeStr}</div>
                  <div className="text-right font-mono">${candle.open.toFixed(2)}</div>
                  <div className="text-right font-mono text-green-400">${candle.high.toFixed(2)}</div>
                  <div className="text-right font-mono text-red-400">${candle.low.toFixed(2)}</div>
                  <div className={`text-right font-mono font-semibold ${candleColor}`}>${candle.close.toFixed(2)}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer: Badge com Preço Atual */}
      <div className="bg-slate-900 border-t border-slate-700 px-3 py-3 flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-500 mb-1">Preço Atual</div>
          <div className="text-lg font-bold text-slate-100">{formattedPrice}</div>
          <div className="mt-2 text-[11px] text-slate-400">
            Meta Binance: <span className="font-mono text-amber-300">{formatUsd(newestEntry?.priceToBeatBinance ?? null)}</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Delta Binance: <span className={`font-mono ${typeof newestEntry?.deltaBinance === 'number' && newestEntry.deltaBinance >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{formatDelta(newestEntry?.deltaBinance ?? null)}</span>
          </div>
        </div>
        <div className={`text-right ${priceChangeColor}`}>
          <div className="flex items-center gap-1">
            {priceChange >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            <span className="text-lg font-bold">{priceChangeSign}{priceChange.toFixed(2)}%</span>
          </div>
          {referencePrice > 0 && (
            <div className="text-xs text-slate-500 mt-1">
              Ref: ${referencePrice.toFixed(2)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};









