/**
 * LatencyPanel.tsx (REFATORADO)
 * 
 * FASE 6.2 — Página Overview (/dashboard)
 * Localização: Coluna 1 (40%), abaixo do BtcPriceChart
 * 
 * Painel de monitoramento de latência:
 * - Linha 1: Lag atual em ms + badge VIÁVEL (verde) ou AGUARDANDO (âmbar)
 * - Linha 2: Margem de execução disponível
 * - Linha 3: Preços lado a lado (Binance | Bitstamp | Coinbase | Oracle estimado)
 * - Linha 4: Probabilidade do oracle atualizar nos próximos 10s (barra)
 * - Mini gráfico: Sparkline dos últimos 20 lags
 * - FreshnessIndicator: mostra status LIVE/STALE/DEGRADED
 * 
 * HISTÓRICO:
 * - Criado originalmente: Fase 5.9
 * - Refatorado: 2026-03-24 para Fase 6.2
 * - Status: ✅ Integrado com latencyStore + FreshnessIndicator (6.3)
 */

'use client';

import React from 'react';
import { useLatencyStore } from '@/store/latencyStore';
import { useDataFreshness } from '@/hooks/useDataFreshness';
import { FreshnessIndicator } from '@/components/ui/FreshnessIndicator';

export function LatencyPanel() {
  const {
    lagCurrentMs,
    marginMs,
    binancePrice,
    bitstampPrice,
    coinbasePrice,
    oracleEstimated,
    oracleUpdateProbability,
    lagHistoryMs,
    getStatus,
  } = useLatencyStore();

  const freshness = useDataFreshness('lag:current', 10000);
  const status = getStatus();
  const statusColor = status === 'VIÁVEL' ? 'text-green-400' : 'text-amber-400';
  const statusBgColor = status === 'VIÁVEL' ? 'bg-green-500/10' : 'bg-amber-500/10';

  // Sparkline: mini gráfico dos últimos 20 lags
  const minLag = Math.min(...lagHistoryMs, lagCurrentMs, 2000);
  const maxLag = Math.max(...lagHistoryMs, lagCurrentMs, 2000);
  const range = maxLag - minLag || 1;

  const sparklinePoints = lagHistoryMs.map((lag) => {
    const normalized = ((lag - minLag) / range) * 100;
    return Math.min(100, Math.max(0, normalized));
  });

  // Cores para sparkline
  const sparklineColor = status === 'VIÁVEL' ? '#00FF88' : '#FF3B5C';

  return (
    <div className="flex flex-col h-auto bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-700 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-300">📡 LATÊNCIA</span>
          <FreshnessIndicator
            status={freshness.status}
            ageMs={freshness.ageMs}
            label="Lag"
            size="sm"
          />
        </div>
      </div>

      {/* Conteúdo */}
      <div className="p-3 space-y-3">
        {/* Linha 1: Lag Atual + Badge Status */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500">Lag Atual:</span>
            <p className="text-lg font-bold text-slate-100">{lagCurrentMs}ms</p>
          </div>
          <div className={`px-3 py-1 rounded text-xs font-semibold ${statusColor} ${statusBgColor}`}>
            {status === 'VIÁVEL' ? '🟢 VIÁVEL' : '🟡 AGUARDANDO'}
          </div>
        </div>

        {/* Linha 2: Margem de Execução */}
        <div className="bg-slate-700/50 rounded px-2 py-1.5">
          <span className="text-xs text-slate-500">Margem Disponível:</span>
          <p className={`text-sm font-semibold ${marginMs > 0 ? 'text-green-400' : 'text-red-400'}`}>
            {marginMs > 0 ? '+' : ''}{marginMs}ms
          </p>
        </div>

        {/* Linha 3: Preços (Tabela) */}
        <div className="bg-slate-700/50 rounded px-2 py-1.5">
          <span className="text-xs text-slate-500 block mb-1">Preços:</span>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500">Binance:</span>
              <p className="text-slate-100 font-mono">${binancePrice ? binancePrice.toFixed(0) : '--'}</p>
            </div>
            <div>
              <span className="text-slate-500">Bitstamp:</span>
              <p className="text-slate-100 font-mono">${bitstampPrice ? bitstampPrice.toFixed(0) : '--'}</p>
            </div>
            <div>
              <span className="text-slate-500">Coinbase:</span>
              <p className="text-slate-100 font-mono">${coinbasePrice ? coinbasePrice.toFixed(0) : '--'}</p>
            </div>
            <div>
              <span className="text-slate-500">Oracle Est.:</span>
              <p className="text-slate-100 font-mono">${oracleEstimated ? oracleEstimated.toFixed(0) : '--'}</p>
            </div>
          </div>
        </div>

        {/* Linha 4: Probabilidade Oracle */}
        <div className="bg-slate-700/50 rounded px-2 py-1.5">
          <span className="text-xs text-slate-500">Oracle nos próximos 10s:</span>
          <div className="mt-1 flex items-center gap-2">
            <div className="flex-1 bg-slate-600 rounded-full h-2 overflow-hidden">
              <div
                className="bg-gradient-to-r from-cyan-400 to-green-400 h-full transition-all"
                style={{ width: `${Math.min(100, oracleUpdateProbability * 100)}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-slate-300 w-10 text-right">
              {Math.round(oracleUpdateProbability * 100)}%
            </span>
          </div>
        </div>

        {/* Mini Sparkline: Histórico de Lags */}
        {lagHistoryMs.length > 0 && (
          <div className="bg-slate-700/50 rounded px-2 py-1.5">
            <span className="text-xs text-slate-500 block mb-1">Histórico (últimos 20):</span>
            <svg width="100%" height="40" className="bg-slate-800 rounded" viewBox="0 0 200 40">
              {/* Grade de fundo */}
              <line x1="0" y1="20" x2="200" y2="20" stroke="#374151" strokeWidth="0.5" />

              {/* Linha do gráfico */}
              <polyline
                points={sparklinePoints.map((p, i) => `${(i / sparklinePoints.length) * 200},${40 - (p * 40) / 100}`).join(' ')}
                fill="none"
                stroke={sparklineColor}
                strokeWidth="1.5"
              />

              {/* Pontos */}
              {sparklinePoints.map((p, i) => (
                <circle
                  key={i}
                  cx={(i / sparklinePoints.length) * 200}
                  cy={40 - (p * 40) / 100}
                  r="1"
                  fill={sparklineColor}
                />
              ))}
            </svg>
            <div className="flex justify-between mt-1 text-xs text-slate-500">
              <span>{minLag}ms</span>
              <span>{maxLag}ms</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}



