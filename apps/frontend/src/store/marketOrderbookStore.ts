import { create } from 'zustand';

export interface MarketOrderbookEntry {
  strategyId: string;
  marketKey: string;
  marketId: string;
  isActive: boolean;
  marketStartAt: string | null;
  marketEndAt: string | null;
  secondsRemaining: number;
  tokenId: string;
  bestBid: number;
  bestAsk: number;
  spread: number;
  midpoint: number;
  bidDepthTop5: number;
  askDepthTop5: number;
  imbalancePct: number;
  source: 'polymarket:ws';
  updatedAt: number;
}

interface MarketOrderbookState {
  entriesByTokenId: Record<string, MarketOrderbookEntry>;
  upsertEntry: (entry: MarketOrderbookEntry) => void;
  pruneForActiveMarket: (strategyId: string, marketKey: string, marketId: string) => void;
  clearEntries: () => void;
}

export const useMarketOrderbookStore = create<MarketOrderbookState>((set) => ({
  entriesByTokenId: {},
  upsertEntry: (entry) =>
    set((state) => ({
      entriesByTokenId: {
        ...state.entriesByTokenId,
        [entry.tokenId]: entry,
      },
    })),
  pruneForActiveMarket: (strategyId, marketKey, marketId) =>
    set((state) => {
      const nextEntries = Object.fromEntries(
        Object.entries(state.entriesByTokenId).filter(([, entry]) => {
          if (entry.strategyId !== strategyId || entry.marketKey !== marketKey) {
            return true;
          }

          return entry.marketId === marketId;
        }),
      );

      return {
        entriesByTokenId: nextEntries,
      };
    }),
  clearEntries: () => set({ entriesByTokenId: {} }),
}));

