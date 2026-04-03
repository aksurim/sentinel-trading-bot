/**
 * SignalFeed.tsx
 * Feed dos últimos 20 sinais gerados pela estratégia
 * 
 * Mostra: direção (▲/▼), estratégia, confiança, status, timestamp relativo
 * Novos sinais entram no topo com animação
 */

'use client';

import React, { useEffect, useState } from 'react';
import { useSignalStore } from '@/store/signalStore';
import { useDataFreshness } from '@/hooks/useDataFreshness';
import { FreshnessIndicator } from '@/components/ui/FreshnessIndicator';
import { ScrollArea } from '@/components/ui/scroll-area';

export const SignalFeed: React.FC = () => {
  const { recentSignals } = useSignalStore();
  const freshness = useDataFreshness('signal:stream', 15000);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Função para calcular tempo relativo
  const getTimeAgo = (timestamp: number): string => {
    const seconds = Math.floor((nowMs - timestamp) / 1000);
    if (seconds < 60) return `há ${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `há ${minutes}m`;
    const hours = Math.floor(minutes / 60);
    return `há ${hours}h`;
  };

  const getSignalColor = (type: string): string => {
    if (type === 'signal:executed') return 'text-green-400';
    if (type === 'signal:new') return 'text-amber-400';
    return 'text-slate-400';
  };

  const getStatusBadge = (type: string): { text: string; bgColor: string } => {
    switch (type) {
      case 'signal:executed':
        return { text: '✓ EXECUTADO', bgColor: 'bg-green-500/10 border-green-700' };
      case 'signal:new':
        return { text: '⚡ NOVO', bgColor: 'bg-amber-500/10 border-amber-700' };
      default:
        return { text: '?', bgColor: 'bg-slate-500/10 border-slate-700' };
    }
  };

  const extractSummary = (payload: unknown): string => {
    if (!payload || typeof payload !== 'object') {
      return 'Sem resumo';
    }

    const record = payload as Record<string, unknown>;
    const normalizeText = (value: unknown): string | null => {
      if (typeof value !== 'string') {
        return null;
      }

      const normalized = value.trim();
      if (!normalized || normalized.toLowerCase() === 'undefined' || normalized.toLowerCase() === 'null') {
        return null;
      }

      return normalized;
    };

    const strategyId = normalizeText(record.strategyId);
    const side = normalizeText(record.side);
    const outcomeSide = normalizeText(record.outcomeSide);

    if (strategyId && side && outcomeSide) {
      return `${strategyId} | ${side} ${outcomeSide}`;
    }

    if (record.signal && typeof record.signal === 'object') {
      const signal = record.signal as Record<string, unknown>;
      const nestedStrategyId = normalizeText(signal.strategyId);
      const direction = normalizeText(signal.direction);
      if (nestedStrategyId && direction) {
        return `${nestedStrategyId} | ${direction}`;
      }
      if (direction) {
        return `Direcao ${direction}`;
      }
    }

    return strategyId ?? 'Sem resumo';
  };

  const extractConfidence = (payload: unknown): string | null => {
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const record = payload as Record<string, unknown>;
    const confidence = typeof record.confidence === 'number' ? record.confidence : null;
    if (confidence !== null && Number.isFinite(confidence)) {
      return `${(confidence * 100).toFixed(0)}%`;
    }

    if (record.signal && typeof record.signal === 'object') {
      const signal = record.signal as Record<string, unknown>;
      const nestedConfidence = typeof signal.confidence === 'number' ? signal.confidence : null;
      if (nestedConfidence !== null && Number.isFinite(nestedConfidence)) {
        return `${(nestedConfidence * 100).toFixed(0)}%`;
      }
    }

    return null;
  };

  return (
    <div className="flex flex-col h-full bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-700 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-300">⚡ SINAIS</span>
          <FreshnessIndicator
            status={freshness.status}
            ageMs={freshness.ageMs}
            label="Sinais"
            size="sm"
          />
        </div>
        <span className="text-xs text-slate-500">{recentSignals.length}</span>
      </div>

      {/* Lista de Sinais */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2">
          {recentSignals.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-sm">
              Nenhum sinal gerado ainda
            </div>
          ) : (
            recentSignals.map((signal) => {
              const status = getStatusBadge(signal.type);
              const timeAgo = getTimeAgo(signal.createdAt);
              const summary = extractSummary(signal.payload);
              const confidence = extractConfidence(signal.payload);

              return (
                <div
                  key={signal.id}
                  className={`p-2 rounded border ${status.bgColor} text-xs font-mono animate-fade-in`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className={`font-bold ${getSignalColor(signal.type)}`}>
                        {signal.type === 'signal:executed' ? '▲' : '⚡'}
                      </span>
                      <span className="text-slate-300 truncate text-xs">
                        {summary}
                      </span>
                    </div>
                    <span className="text-slate-500 whitespace-nowrap text-xs">
                      {timeAgo}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className={status.bgColor.includes('green') ? 'text-green-300' : 'text-amber-300'}>
                      {status.text}
                    </span>
                    {confidence ? (
                      <span className="text-[11px] text-cyan-300">conf {confidence}</span>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
};

