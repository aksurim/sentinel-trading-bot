/**
 * FreshnessIndicator.tsx
 * Componente visual reutilizável que mostra status de frescor dos dados
 * 
 * Status:
 * - LIVE: ponto verde pulsante (dado ao vivo)
 * - STALE: ponto âmbar estático (dado desatualizado)
 * - DEGRADED: ponto vermelho (fonte indisponível)
 */

'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';

export type FreshnessStatus = 'LIVE' | 'STALE' | 'DEGRADED';

interface FreshnessIndicatorProps {
  status: FreshnessStatus;
  ageMs?: number;
  label?: string;
  showLabel?: boolean;
  size?: 'sm' | 'md';
}

export const FreshnessIndicator: React.FC<FreshnessIndicatorProps> = ({
  status,
  ageMs = 0,
  label,
  showLabel = true,
  size = 'md',
}) => {
  // Calcular tooltip com idade dos dados
  const ageSeconds = (ageMs / 1000).toFixed(1);
  const tooltipText =
    status === 'LIVE'
      ? 'Dado ao vivo'
      : status === 'STALE'
        ? `Dado antigo há ${ageSeconds}s`
        : 'Fonte indisponível';

  const dotSizeClasses = size === 'sm' ? 'w-2 h-2' : 'w-3 h-3';
  const dotClasses = {
    LIVE: `${dotSizeClasses} bg-green-500 animate-pulse`,
    STALE: `${dotSizeClasses} bg-amber-500`,
    DEGRADED: `${dotSizeClasses} bg-red-500`,
  };

  return (
    <div className="flex items-center gap-2">
      {/* Indicador visual */}
      <div
        className={`rounded-full ${dotClasses[status]}`}
        title={tooltipText}
        aria-label={tooltipText}
      />

      {/* Label opcional */}
      {showLabel && (
        <span
          className={`text-xs font-medium ${
            status === 'LIVE'
              ? 'text-green-400'
              : status === 'STALE'
                ? 'text-amber-400'
                : 'text-red-400'
          }`}
          title={label ? `${label}: ${tooltipText}` : tooltipText}
        >
          {status === 'LIVE'
            ? 'LIVE'
            : status === 'STALE'
              ? `Antigo ${ageSeconds}s`
              : 'INDISPONÍVEL'}
        </span>
      )}
    </div>
  );
};

/**
 * AlertBanner.tsx
 * Banner que aparece quando uma fonte crítica cai por > 10s
 */

interface AlertBannerProps {
  isVisible: boolean;
  sourceLabel: string;
}

export const DataUnavailableBanner: React.FC<AlertBannerProps> = ({
  isVisible,
  sourceLabel,
}) => {
  if (!isVisible) return null;

  return (
    <div className="fixed top-20 left-0 right-0 z-50 bg-red-900/80 backdrop-blur border-b border-red-700 px-4 py-3 flex items-center gap-3">
      <AlertCircle size={18} className="text-red-400 flex-shrink-0" />
      <div className="flex-1">
        <p className="text-sm font-medium text-red-300">
          ⚠️ Fonte crítica desconectada: <span className="text-red-100">{sourceLabel}</span>
        </p>
        <p className="text-xs text-red-400 mt-0.5">
          O bot está operando com risco aumentado. Reconecte ou pause o bot.
        </p>
      </div>
    </div>
  );
};

