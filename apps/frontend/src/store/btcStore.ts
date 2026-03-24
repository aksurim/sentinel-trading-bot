/**
 * btcStore.ts
 * 
 * FASE 6.2 — Página Overview (/dashboard)
 * Componente: BtcPriceChart
 * 
 * Store Zustand para gerenciar dados BTC em tempo real:
 * - Candles OHLCV 1min (últimos 30 minutos)
 * - Preço de referência do contrato ativo
 * - Preço atual e variação percentual
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.2 Overview (parte de Coluna 1)
 * - Socket.io: btc:candles:1m, btc:price
 */

import { create } from 'zustand';

export interface CandleData {
  time: number; // Unix timestamp em segundos
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface BtcStore {
  candles: CandleData[];
  referencePrice: number;
  lastPrice: number;
  priceChange: number; // percentual
  lastUpdate: number;

  // Actions
  addCandle: (candle: CandleData) => void;
  setReferencePrice: (price: number) => void;
  updateLastPrice: (price: number) => void;
  clearCandles: () => void;

  // Selectors
  getCandles: (count?: number) => CandleData[];
  getCandleCount: () => number;
}

const MAX_CANDLES = 30;

export const useBtcStore = create<BtcStore>((set, get) => ({
  candles: [],
  referencePrice: 0,
  lastPrice: 0,
  priceChange: 0,
  lastUpdate: Date.now(),

  addCandle: (candle: CandleData) => {
    set((state) => {
      const newCandles = [...state.candles, candle];

      // Implementar buffer circular: manter apenas últimos 30 candles
      if (newCandles.length > MAX_CANDLES) {
        newCandles.shift();
      }

      // Calcular priceChange com base no primeiro candle (abertura) vs. preço atual
      const firstCandle = newCandles[0];
      const latestCandle = newCandles[newCandles.length - 1];
      const priceChange = firstCandle && latestCandle
        ? ((latestCandle.close - firstCandle.open) / firstCandle.open) * 100
        : 0;

      return {
        candles: newCandles,
        priceChange,
        lastUpdate: Date.now(),
      };
    });
  },

  setReferencePrice: (price: number) => {
    set({ referencePrice: price, lastUpdate: Date.now() });
  },

  updateLastPrice: (price: number) => {
    set((state) => {
      // Recalcular priceChange com base no preço mais recente
      const firstCandle = state.candles[0];
      const priceChange = firstCandle
        ? ((price - firstCandle.open) / firstCandle.open) * 100
        : 0;

      return {
        lastPrice: price,
        priceChange,
        lastUpdate: Date.now(),
      };
    });
  },

  clearCandles: () => {
    set({
      candles: [],
      lastPrice: 0,
      priceChange: 0,
      lastUpdate: Date.now(),
    });
  },

  getCandles: (count = 30) => {
    return get().candles.slice(-count);
  },

  getCandleCount: () => {
    return get().candles.length;
  },
}));

