/**
 * dataFreshnessStore.ts
 * Zustand store para rastrear timestamps de atualização de cada fonte de dados
 * 
 * Fontes:
 * - btc:price:live
 * - lag:current
 * - oracle:estimated_price
 * - position:update
 * - signal:new
 * - bot:logs
 */

import { create } from 'zustand';

interface SourceData {
  lastUpdateMs: number;
  label: string;
  ttlMs: number;
}

interface DataFreshnessStore {
  sources: Record<string, SourceData>;
  updateSourceTimestamp: (sourceKey: string, timestamp?: number) => void;
  registerSource: (sourceKey: string, label: string, ttlMs: number) => void;
  getSourceStatus: (sourceKey: string) => SourceData | undefined;
  markAllDegraded: () => void;
}

// TTLs padrão por tipo de fonte (em ms)
const DEFAULT_TTLS: Record<string, number> = {
  'btc:price:live': 5000,
  'lag:current': 10000,
  'oracle:estimated_price': 30000,
  'position:update': 3000,
  'signal:new': 60000,
  'signal:stream': 15000,
  'bot:logs': 10000,
};

export const useDataFreshnessStore = create<DataFreshnessStore>((set, get) => ({
  sources: {},

  registerSource: (sourceKey: string, label: string, ttlMs?: number) => {
    set((state) => {
      if (state.sources[sourceKey]) {
        return state; // Já registrado
      }
      return {
        sources: {
          ...state.sources,
          [sourceKey]: {
            lastUpdateMs: Date.now(),
            label,
            ttlMs: ttlMs ?? DEFAULT_TTLS[sourceKey] ?? 10000,
          },
        },
      };
    });
  },

  updateSourceTimestamp: (sourceKey: string, timestamp?: number) => {
    set((state) => {
      const existingSource = state.sources[sourceKey];
      const ttlMs = existingSource?.ttlMs ?? DEFAULT_TTLS[sourceKey] ?? 10000;

      return {
        sources: {
          ...state.sources,
          [sourceKey]: {
            lastUpdateMs: timestamp ?? Date.now(),
            label: existingSource?.label ?? sourceKey,
            ttlMs,
          },
        },
      };
    });
  },

  getSourceStatus: (sourceKey: string) => {
    return get().sources[sourceKey];
  },

  markAllDegraded: () => {
    set((state) => {
      const degradedSources = Object.entries(state.sources).reduce(
        (acc, [key, data]) => {
          acc[key] = {
            ...data,
            lastUpdateMs: Date.now() - data.ttlMs * 2, // Marcar como degradado
          };
          return acc;
        },
        {} as Record<string, SourceData>
      );

      return { sources: degradedSources };
    });
  },
}));

