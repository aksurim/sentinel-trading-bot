/**
 * useDataFreshness.ts
 * Hook que monitora o tempo decorrido desde a última atualização de cada fonte de dados
 * 
 * Retorna: { status: 'LIVE' | 'STALE' | 'DEGRADED', ageMs: number }
 * 
 * TTLs:
 * - btc:price:live → 5000ms
 * - lag:current → 10000ms
 * - oracle:estimated_price → 30000ms
 * - position:update → 3000ms
 * - signal:new → 60000ms
 */

import { useEffect, useState } from 'react';
import { useDataFreshnessStore } from '@/store/dataFreshnessStore';

export type FreshnessStatus = 'LIVE' | 'STALE' | 'DEGRADED';

interface UseFreshnessReturn {
  status: FreshnessStatus;
  ageMs: number;
  isStale: boolean;
  isDegraded: boolean;
}

export const useDataFreshness = (sourceKey: string, ttlMs: number): UseFreshnessReturn => {
  const { sources } = useDataFreshnessStore();
  const [freshness, setFreshness] = useState<UseFreshnessReturn>({
    status: 'LIVE',
    ageMs: 0,
    isStale: false,
    isDegraded: false,
  });

  useEffect(() => {
    // Atualizar status a cada 500ms
    const interval = setInterval(() => {
      const sourceData = sources[sourceKey];

      if (!sourceData) {
        // Fonte não registrada ainda
        setFreshness({
          status: 'DEGRADED',
          ageMs: Infinity,
          isStale: true,
          isDegraded: true,
        });
        return;
      }

      const now = Date.now();
      const ageMs = now - sourceData.lastUpdateMs;

      // Calcular status baseado em age vs TTL
      let status: FreshnessStatus;
      if (ageMs < ttlMs * 0.8) {
        status = 'LIVE';
      } else if (ageMs < ttlMs * 2) {
        status = 'STALE';
      } else {
        status = 'DEGRADED';
      }

      setFreshness({
        status,
        ageMs,
        isStale: status === 'STALE' || status === 'DEGRADED',
        isDegraded: status === 'DEGRADED',
      });
    }, 500);

    return () => clearInterval(interval);
  }, [sourceKey, ttlMs, sources]);

  return freshness;
};

