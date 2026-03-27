/**
 * positionStore.ts
 * Store Zustand para posições abertas e histórico
 * 
 * Mantém Map de posições abertas + lista de posições fechadas
 */

import { create } from 'zustand';

export interface OpenPosition {
  id: string;
  accountId: string;
  marketName: string;
  marketSlug: string;
  side: 'YES' | 'NO';
  entryPrice: number;
  currentPrice: number;
  currentPnL: number;
  currentPnLPercent: number;
  positionSize: number; // em USDC
  resolutionTime: number; // timestamp em ms
  isBeingMonitored: boolean;
  lastUpdate: number;
}

interface PositionStore {
  openPositions: Map<string, OpenPosition>;
  closedPositions: OpenPosition[];
  
  // Actions
  addPosition: (position: OpenPosition) => void;
  updatePosition: (id: string, updates: Partial<OpenPosition>) => void;
  closePosition: (id: string, exitType: string, exitPrice: number) => void;
  clearPositions: () => void;
  
  // Selectors
  getOpenPositions: () => OpenPosition[];
  getOpenPositionCount: () => number;
  getPositionById: (id: string) => OpenPosition | undefined;
  getTotalOpenPnL: () => number;
  getWinRate: () => number;
}

export const usePositionStore = create<PositionStore>((set, get) => ({
  openPositions: new Map(),
  closedPositions: [],

  addPosition: (position: OpenPosition) => {
    set((state) => {
      const newMap = new Map(state.openPositions);
      newMap.set(position.id, position);
      return { openPositions: newMap };
    });
  },

  updatePosition: (id: string, updates: Partial<OpenPosition>) => {
    set((state) => {
      const newMap = new Map(state.openPositions);
      const existing = newMap.get(id);
      if (existing) {
        newMap.set(id, { ...existing, ...updates, lastUpdate: Date.now() });
      }
      return { openPositions: newMap };
    });
  },

  closePosition: (id: string, exitType: string, exitPrice: number) => {
    set((state) => {
      const position = state.openPositions.get(id);
      if (!position) return state;

      const newMap = new Map(state.openPositions);
      newMap.delete(id);

      const closedPosition: OpenPosition = {
        ...position,
        currentPrice: exitPrice,
        currentPnL: (exitPrice - position.entryPrice) * position.positionSize / position.entryPrice,
        currentPnLPercent: ((exitPrice - position.entryPrice) / position.entryPrice) * 100,
      };

      return {
        openPositions: newMap,
        closedPositions: [closedPosition, ...state.closedPositions],
      };
    });
  },

  clearPositions: () => {
    set({ openPositions: new Map(), closedPositions: [] });
  },

  getOpenPositions: () => {
    return Array.from(get().openPositions.values());
  },

  getOpenPositionCount: () => {
    return get().openPositions.size;
  },

  getPositionById: (id: string) => {
    return get().openPositions.get(id);
  },

  getTotalOpenPnL: () => {
    const positions = Array.from(get().openPositions.values());
    return positions.reduce((sum, pos) => sum + pos.currentPnL, 0);
  },

  getWinRate: () => {
    const closed = get().closedPositions;
    if (closed.length === 0) return 0;
    const winners = closed.filter((pos) => pos.currentPnL > 0).length;
    return (winners / closed.length) * 100;
  },
}));

