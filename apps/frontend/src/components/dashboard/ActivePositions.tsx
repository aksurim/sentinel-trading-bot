/**
 * ActivePositions.tsx
 * 
 * FASE 6.2 — Página Overview (/dashboard)
 * Localização: Coluna 2 (35%), acima do SignalFeed
 * 
 * Painel de posições abertas em tempo real:
 * - Card por posição com: nome, lado (YES/NO), preços, PnL, countdown
 * - PnL atualiza via Socket.io a cada 500ms
 * - Countdown em tempo real (sem drift)
 * - Ícone "monitorado" quando ExitManager está ativo
 * - Animação suave ao fechar posição
 * - FreshnessIndicator: mostra status LIVE/STALE/DEGRADED
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.2 Overview (Coluna 2, componente principal)
 * - Socket.io: position:update, position:early_exit
 * - Status: ✅ Integrado com FreshnessIndicator (6.3)
 */

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { OpenPosition, usePositionStore } from '@/store/positionStore';
import { useDataFreshness } from '@/hooks/useDataFreshness';
import { FreshnessIndicator } from '@/components/ui/FreshnessIndicator';
import { Eye } from 'lucide-react';

export const ActivePositions: React.FC = () => {
  const openPositions = usePositionStore((state) => state.openPositions);
  const positions = useMemo(() => Array.from(openPositions.values()), [openPositions]);
  const freshness = useDataFreshness('position:update', 3000);
  const [countdowns, setCountdowns] = useState<Record<string, number>>({});

  // Atualizar countdowns a cada 1 segundo
  useEffect(() => {
    const interval = setInterval(() => {
      const newCountdowns: Record<string, number> = {};
      positions.forEach((pos) => {
        const now = Date.now();
        const remaining = Math.max(0, pos.resolutionTime - now);
        newCountdowns[pos.id] = remaining;
      });
      setCountdowns(newCountdowns);
    }, 1000);

    return () => clearInterval(interval);
  }, [positions]);

  // Formatar tempo restante
  const formatTimeRemaining = (ms: number): string => {
    const totalSeconds = Math.floor(ms / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (days > 0) return `${days}d ${hours}h ${minutes}m`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m ${seconds}s`;
  };

  // Calcular barra de progresso
  const getProgressPercentage = (pos: OpenPosition): number => {
    const totalDuration = Math.max(1, pos.resolutionTime - pos.lastUpdate);
    const remaining = countdowns[pos.id] || 0;
    return Math.max(0, Math.min(100, (remaining / totalDuration) * 100));
  };

  return (
    <div className="flex flex-col h-auto bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-700 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-300">📈 POSIÇÕES ABERTAS</span>
          <FreshnessIndicator
            status={freshness.status}
            ageMs={freshness.ageMs}
            label="Posições"
            size="sm"
          />
        </div>
        <span className="text-xs text-slate-500 font-semibold">{positions.length}</span>
      </div>

      {/* Lista de Posições */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {positions.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            Nenhuma posição aberta
          </div>
        ) : (
          positions.map((pos) => {
            const pnlColor = pos.currentPnL >= 0 ? 'text-green-400' : 'text-red-400';
            const sideColor = pos.side === 'YES' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-amber-500/20 text-amber-300';
            const progress = getProgressPercentage(pos);
            const timeRemaining = formatTimeRemaining(countdowns[pos.id] || 0);

            return (
              <div
                key={pos.id}
                className="bg-slate-700/50 border border-slate-600 rounded-lg p-2 text-xs space-y-1 hover:border-slate-500 transition-colors"
              >
                {/* Nome do mercado + Badge + Monitorado */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-300 font-semibold truncate">{pos.marketName}</p>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <span className={`px-2 py-0.5 rounded font-semibold ${sideColor}`}>
                      {pos.side === 'YES' ? 'YES' : 'NO'}
                    </span>
                    {pos.isBeingMonitored && (
                      <Eye size={14} className="text-blue-400" />
                    )}
                  </div>
                </div>

                {/* Preços e PnL */}
                <div className="flex items-center justify-between gap-2 text-slate-400">
                  <div>
                    <span className="text-slate-500">Entrada:</span>
                    <span className="text-slate-200 font-mono ml-1">${pos.entryPrice.toFixed(4)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Atual:</span>
                    <span className="text-slate-200 font-mono ml-1">${pos.currentPrice.toFixed(4)}</span>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold font-mono ${pnlColor}`}>
                      {pos.currentPnL >= 0 ? '+' : ''} ${pos.currentPnL.toFixed(2)}
                    </p>
                    <p className={`text-xs ${pnlColor}`}>
                      {pos.currentPnLPercent >= 0 ? '+' : ''}{pos.currentPnLPercent.toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* Tamanho */}
                <div className="text-slate-500">
                  Tamanho: <span className="text-slate-300 font-mono">{pos.positionSize.toFixed(2)} USDC</span>
                </div>

                {/* Barra de Tempo + Countdown */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">⏰ Resolução:</span>
                    <span className="text-slate-300 font-mono font-semibold">{timeRemaining}</span>
                  </div>
                  <div className="bg-slate-600 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        progress > 50
                          ? 'bg-gradient-to-r from-green-500 to-yellow-500'
                          : progress > 20
                            ? 'bg-gradient-to-r from-yellow-500 to-red-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};


