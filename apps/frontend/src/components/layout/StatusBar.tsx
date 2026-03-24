/**
 * StatusBar.tsx
 * Barra com 4 métricas ao vivo: PnL Hoje | Trades Hoje | Win Rate | Posições Abertas
 * Cada métrica exibe valor + tendência + badge de frescor
 */

'use client';

import React from 'react';
import { TrendingUp, TrendingDown, Activity, Award, Target } from 'lucide-react';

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
  // TODO: integrar com botStore (Zustand) para dados reais
  const metrics = [
    {
      label: 'PnL Hoje',
      value: '+$245,50',
      trend: 12.5,
      icon: <TrendingUp size={18} className="text-green-400" />,
      isFresh: true,
    },
    {
      label: 'Trades Hoje',
      value: '8',
      trend: 0,
      icon: <Activity size={18} className="text-cyan-400" />,
      isFresh: true,
    },
    {
      label: 'Win Rate',
      value: '75%',
      trend: 5,
      icon: <Award size={18} className="text-amber-400" />,
      isFresh: true,
    },
    {
      label: 'Posições Abertas',
      value: '3',
      trend: undefined,
      icon: <Target size={18} className="text-red-400" />,
      isFresh: true,
    },
  ];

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

