'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useSignalStore } from '@/store/signalStore';
import type { SimulatorTrade } from '@/store/simulatorStore';

interface CurrentSignal {
  timestamp: number;
  type: 'BUY_UP' | 'BUY_DOWN' | 'SELL_UP' | 'SELL_DOWN';
  confidence: number | null;
  pnl: number | null;
}

interface TradeSignalCardProps {
  latestTrade?: SimulatorTrade | null;
}

type SignalLikePayload = {
  signal?: {
    side?: 'BUY_YES' | 'BUY_NO';
    direction?: 'UP' | 'DOWN' | 'BUY_YES' | 'BUY_NO' | 'SKIP';
    confidence?: number;
  };
};

const parseSignalFromSocketPayload = (payload: unknown): CurrentSignal | null => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const typedPayload = payload as SignalLikePayload;
  const signal = typedPayload.signal;
  if (!signal) {
    return null;
  }

  const direction = signal.direction;
  const side = signal.side;

  if (side === 'BUY_YES' || direction === 'UP' || direction === 'BUY_YES') {
    return { timestamp: Date.now(), type: 'BUY_UP', confidence: signal.confidence ?? null, pnl: null };
  }

  if (side === 'BUY_NO' || direction === 'DOWN' || direction === 'BUY_NO') {
    return { timestamp: Date.now(), type: 'BUY_DOWN', confidence: signal.confidence ?? null, pnl: null };
  }

  return null;
};

export const TradeSignalCard: React.FC<TradeSignalCardProps> = ({ latestTrade = null }) => {
  const recentSignals = useSignalStore((state) => state.recentSignals);
  const [nowMs, setNowMs] = useState<number>(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const currentSignal = useMemo<CurrentSignal | null>(() => {
    if (latestTrade) {
      const type = `${latestTrade.side}_${latestTrade.outcomeSide}` as CurrentSignal['type'];
      return {
        timestamp: latestTrade.createdAt,
        type,
        confidence: null,
        pnl: latestTrade.side === 'SELL' ? (latestTrade.netPnlUsdc ?? latestTrade.realizedPnlUsdc ?? null) : null,
      };
    }

    const newestSignal = recentSignals[0];
    if (!newestSignal) {
      return null;
    }

    return parseSignalFromSocketPayload(newestSignal.payload);
  }, [latestTrade, recentSignals]);

  const signalConfig = {
    BUY_UP: {
      color: 'bg-emerald-600',
      icon: '📈',
      label: 'BUY UP',
    },
    BUY_DOWN: {
      color: 'bg-rose-600',
      icon: '📉',
      label: 'BUY DOWN',
    },
    SELL_UP: {
      color: 'bg-emerald-700',
      icon: '✅',
      label: 'SELL UP',
    },
    SELL_DOWN: {
      color: 'bg-rose-700',
      icon: '✅',
      label: 'SELL DOWN',
    },
  };

  const SIGNAL_TTL_MS = 15_000;
  const isExpired = currentSignal ? nowMs - currentSignal.timestamp > SIGNAL_TTL_MS : true;

  if (!currentSignal || isExpired) {
    return (
      <div className="w-full h-32 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center">
        <div className="text-center">
          <div className="text-3xl text-slate-500">—</div>
          <div className="text-xs text-slate-600 mt-2">Aguardando sinal atual...</div>
        </div>
      </div>
    );
  }

  const config = signalConfig[currentSignal.type!];

  return (
    <div
      className={`
        w-full rounded-lg border-2 flex items-center justify-between p-6 shadow-lg
        transition-all duration-300 animate-pulse ${config.color} border-yellow-300
      `}
    >
      <div className="flex items-center gap-4">
        <div className="text-5xl">{config.icon}</div>
        <div>
          <div className="text-white font-bold text-2xl">{config.label}</div>
          {typeof currentSignal.confidence === 'number' ? (
            <div className="text-white text-sm opacity-80">
              Confiança: {(currentSignal.confidence * 100).toFixed(0)}%
            </div>
          ) : null}
        </div>
      </div>

      <div className="text-right">
        {typeof currentSignal.pnl === 'number' && (
          <div className={`text-lg font-bold font-mono ${currentSignal.pnl > 0 ? 'text-emerald-200' : 'text-rose-200'}`}>
            {currentSignal.pnl > 0 ? '+' : ''}${currentSignal.pnl.toFixed(2)}
          </div>
        )}
        <div className="text-white text-xs opacity-70 mt-1">
          {new Date(currentSignal.timestamp).toLocaleTimeString()}
        </div>
      </div>
    </div>
  );
};

