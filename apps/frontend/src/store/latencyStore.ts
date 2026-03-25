/**
 * latencyStore.ts
 * 
 * FASE 6.2 — Página Overview (/dashboard)
 * Componente: LatencyPanel
 * 
 * Store Zustand para gerenciar dados de latência e oracles:
 * - Lag atual em ms (Binance vs. Oracle Polymarket)
 * - Histórico dos últimos 20 lags
 * - Margem de execução disponível
 * - Preços de múltiplas exchanges (Binance, Bitstamp, Coinbase, Oracle estimado)
 * - Probabilidade do oracle atualizar nos próximos 10s
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.2 Overview (parte de Coluna 1)
 * - Socket.io: latency:update
 */

import { create } from 'zustand';

interface LatencyStore {
  lagCurrentMs: number;
  lagViable: boolean;
  lagHistoryMs: number[];
  marginMs: number;
  binancePrice: number;
  bitstampPrice: number;
  coinbasePrice: number;
  oracleEstimated: number;
  oracleUpdateProbability: number; // 0-1
  lastUpdate: number;

  // Actions
  updateLagData: (data: Partial<LatencyStore>) => void;
  addLagHistory: (lag: number) => void;
  clearHistory: () => void;

  // Selectors
  getStatus: () => 'VIÁVEL' | 'AGUARDANDO';
  getLagHistoryForChart: () => { time: number; value: number }[];
}

const MAX_LAG_HISTORY = 20;

export const useLatencyStore = create<LatencyStore>((set, get) => ({
  lagCurrentMs: 0,
  lagViable: false,
  lagHistoryMs: [],
  marginMs: 0,
  binancePrice: 0,
  bitstampPrice: 0,
  coinbasePrice: 0,
  oracleEstimated: 0,
  oracleUpdateProbability: 0,
  lastUpdate: Date.now(),

  updateLagData: (data) => {
    set((state) => ({
      ...state,
      ...data,
      lastUpdate: Date.now(),
    }));
  },

  addLagHistory: (lag: number) => {
    set((state) => {
      const newHistory = [...state.lagHistoryMs, lag];

      // Manter apenas os últimos 20
      if (newHistory.length > MAX_LAG_HISTORY) {
        newHistory.shift();
      }

      return {
        lagHistoryMs: newHistory,
      };
    });
  },

  clearHistory: () => {
    set({
      lagHistoryMs: [],
    });
  },

  getStatus: () => {
    const state = get();
    if (state.lastUpdate <= 0) {
      return 'AGUARDANDO';
    }

    return state.lagViable ? 'VIÁVEL' : 'AGUARDANDO';
  },

  getLagHistoryForChart: () => {
    const history = get().lagHistoryMs;
    return history.map((lag, index) => ({
      time: index,
      value: lag,
    }));
  },
}));

