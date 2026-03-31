'use client';

import React, { useState, useEffect } from 'react';

interface TradeSignal {
  timestamp: number;
  type: 'BUY_UP' | 'BUY_DOWN' | 'SELL_UP' | 'SELL_DOWN' | null;
  confidence: number;
  pnl?: number;
  duration?: number;
}

export const TradeSignalCard: React.FC = () => {
  const [currentSignal, setCurrentSignal] = useState<TradeSignal | null>(null);

  const signalConfig = {
    BUY_UP: {
      color: 'bg-emerald-500',
      icon: '📈',
      label: 'COMPRA UP',
    },
    BUY_DOWN: {
      color: 'bg-rose-500',
      icon: '📉',
      label: 'COMPRA DOWN',
    },
    SELL_UP: {
      color: 'bg-emerald-600',
      icon: '✅',
      label: 'VENDA UP',
    },
    SELL_DOWN: {
      color: 'bg-rose-600',
      icon: '✅',
      label: 'VENDA DOWN',
    },
  };

  if (!currentSignal) {
    return (
      <div className="w-full h-32 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center">
        <div className="text-center">
          <div className="text-3xl text-slate-500">—</div>
          <div className="text-xs text-slate-600 mt-2">Aguardando sinal...</div>
        </div>
      </div>
    );
  }

  const config = signalConfig[currentSignal.type!];

  return (
    <div
      className={`
        w-full rounded-lg border-2 flex items-center justify-between p-6
        transition-all duration-300 animate-pulse
        ${config.color} border-yellow-300
      `}
    >
      <div className="flex items-center gap-4">
        <div className="text-5xl">{config.icon}</div>
        <div>
          <div className="text-white font-bold text-2xl">{config.label}</div>
          <div className="text-white text-sm opacity-80">
            Confiança: {(currentSignal.confidence * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      <div className="text-right">
        <div className="text-white text-lg font-mono">
          Tick {currentSignal.duration}
        </div>
        {currentSignal.pnl !== undefined && (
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

