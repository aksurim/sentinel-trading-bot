/**
 * StatusBar.tsx
 * Barra com 4 métricas ao vivo: PnL Hoje | Trades Hoje | Win Rate | Posições Abertas
 * Cada métrica exibe valor + tendência + badge de frescor
 */

'use client';

import React, { useEffect, useState } from 'react';
import { TrendingUp, Activity, Award, Target } from 'lucide-react';
import { useBotStore } from '@/store/botStore';
import { useSimulatorStore } from '@/store/simulatorStore';
import { usePositionStore } from '@/store/positionStore';
import { useSignalStore } from '@/store/signalStore';

interface MetricProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: number; // percentual de tendência (positivo = seta verde)
  isFresh?: boolean;
}

const MetricCard: React.FC<MetricProps> = ({ label, value, icon, trend, isFresh = true }) => {
  const isTrendPositive = trend ? trend >= 0 : true;

  return (
    <div className="flex-1 bg-slate-800 border border-slate-700 rounded-lg p-3 flex items-start justify-between hover:border-slate-600 transition-colors">
      <div className="flex-1">
        <p className="text-xs text-slate-400 mb-1">{label}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-lg font-semibold text-slate-100">{value}</span>
          {trend !== undefined && (
            <span
              className={`text-xs font-medium ${
                isTrendPositive ? 'text-green-400' : 'text-red-400'
              }`}
            >
              {isTrendPositive ? '+' : ''}{trend}%
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col items-end gap-2">
        <div className="text-slate-400">{icon}</div>
        {/* Badge de frescor */}
        <div
          className={`w-2 h-2 rounded-full ${
            isFresh ? 'bg-green-500 animate-pulse' : 'bg-amber-500'
          }`}
          title={isFresh ? 'Dado ao vivo' : 'Dado desatualizado'}
        ></div>
      </div>
    </div>
  );
};

export const StatusBar: React.FC = () => {
  const botStatus = useBotStore((state) => state.botStatus);
  const simulatorSummary = useSimulatorStore((state) => state.summary);
  const [metrics, setMetrics] = useState(() => [
    {
      label: 'PnL Hoje',
      value: '$0,00',
      trend: 0,
      icon: <TrendingUp size={18} className="text-green-400" />,
      isFresh: false,
    },
    {
      label: 'Trades Hoje',
      value: '0',
      trend: 0,
      icon: <Activity size={18} className="text-cyan-400" />,
      isFresh: false,
    },
    {
      label: 'Win Rate',
      value: '0%',
      trend: 0,
      icon: <Award size={18} className="text-amber-400" />,
      isFresh: false,
    },
    {
      label: 'Posições Abertas',
      value: '0',
      trend: undefined,
      icon: <Target size={18} className="text-red-400" />,
      isFresh: false,
    },
  ]);

  useEffect(() => {
    const refreshAggregates = () => {
      const positionState = usePositionStore.getState();
      const signalState = useSignalStore.getState();

      const openPositions = Array.from(positionState.openPositions.values());
      const closedPositions = positionState.closedPositions;
      const openPnl = openPositions.reduce((sum, pos) => sum + pos.currentPnL, 0);
      const closedPnl = closedPositions.reduce((sum, pos) => sum + pos.currentPnL, 0);
      const totalPnl = openPnl + closedPnl;

      const executedSignals = signalState.recentSignals.filter(
        (signal) => signal.type === 'signal:executed',
      ).length;

      const winners = closedPositions.filter((pos) => pos.currentPnL > 0).length;
      const winRate = closedPositions.length > 0 ? (winners / closedPositions.length) * 100 : 0;

      const isFresh = botStatus === 'CONNECTED';

      const simulatorTrades = simulatorSummary?.totalTrades ?? 0;
      const simulatorPnl = simulatorSummary?.realizedPnlUsdc ?? 0;
      const simulatorOpen = simulatorSummary?.openPosition ? 1 : 0;
      const simulatorWinRate =
        simulatorSummary && simulatorSummary.sellCount > 0
          ? Number(((simulatorSummary.trades.filter((trade) => (trade.realizedPnlUsdc ?? 0) > 0).length /
              simulatorSummary.sellCount) *
              100).toFixed(0))
          : null;

      setMetrics([
        {
          label: 'PnL Hoje',
          value: `${(simulatorSummary ? simulatorPnl : totalPnl) >= 0 ? '+' : ''}$${(simulatorSummary ? simulatorPnl : totalPnl).toFixed(2)}`,
          trend: Number(((simulatorSummary ? simulatorPnl : totalPnl) / 100).toFixed(2)),
          icon: <TrendingUp size={18} className="text-green-400" />,
          isFresh,
        },
        {
          label: 'Trades Hoje',
          value: String(simulatorSummary ? simulatorTrades : executedSignals),
          trend: 0,
          icon: <Activity size={18} className="text-cyan-400" />,
          isFresh,
        },
        {
          label: 'Win Rate',
          value: `${(simulatorSummary && simulatorWinRate !== null ? simulatorWinRate : winRate).toFixed(0)}%`,
          trend: Number(((simulatorSummary && simulatorWinRate !== null ? simulatorWinRate : winRate) / 10).toFixed(2)),
          icon: <Award size={18} className="text-amber-400" />,
          isFresh,
        },
        {
          label: 'Posições Abertas',
          value: String(simulatorSummary ? simulatorOpen : openPositions.length),
          trend: undefined,
          icon: <Target size={18} className="text-red-400" />,
          isFresh,
        },
      ]);
    };

    refreshAggregates();
    const interval = setInterval(refreshAggregates, 5000);

    return () => clearInterval(interval);
  }, [botStatus, simulatorSummary]);

  return (
    <div className="h-auto bg-slate-950 border-b border-slate-700 px-4 py-3">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {metrics.map((metric, idx) => (
          <MetricCard
            key={idx}
            label={metric.label}
            value={metric.value}
            icon={metric.icon}
            trend={metric.trend}
            isFresh={metric.isFresh}
          />
        ))}
      </div>
    </div>
  );
};

