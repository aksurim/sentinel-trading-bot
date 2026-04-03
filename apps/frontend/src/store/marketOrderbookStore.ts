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
  outcomeSide: 'UP' | 'DOWN';
  bestBid: number;
  bestAsk: number;
  spread: number;
  midpoint: number;
  bidDepthTop5: number;
  askDepthTop5: number;
  imbalancePct: number;
  currentPricePolymarket: number | null;
  priceToBeatPolymarket: number | null;
  deltaPolymarket: number | null;
  capturedAtPolymarket: number | null;
  currentPriceBinance: number | null;
  priceToBeatBinance: number | null;
  deltaBinance: number | null;
  capturedAtBinance: number | null;
  isWindowReady: boolean;
  blockedReason: 'AGUARDANDO_NOVA_JANELA' | 'AGUARDANDO_CAPTURA_BEAT' | null;
  source: 'polymarket:ws';
  updatedAt: number;
}

export interface MarketOrderbookTransition {
  marketId: string;
  startedAt: number;
  firstLiveAt: number | null;
}

interface MarketOrderbookState {
  entriesByTokenId: Record<string, MarketOrderbookEntry>;
  transitionsByScope: Record<string, MarketOrderbookTransition>;
  upsertEntry: (entry: MarketOrderbookEntry) => void;
  pruneForActiveMarket: (strategyId: string, marketKey: string, marketId: string) => void;
  startTransition: (strategyId: string, marketKey: string, marketId: string) => void;
  markTransitionLive: (strategyId: string, marketKey: string, marketId: string) => void;
  clearEntries: () => void;
}

const buildScopeKey = (strategyId: string, marketKey: string): string => `${strategyId}:${marketKey}`;

export const useMarketOrderbookStore = create<MarketOrderbookState>((set) => ({
  entriesByTokenId: {},
  transitionsByScope: {},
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
  startTransition: (strategyId, marketKey, marketId) =>
    set((state) => {
      const scopeKey = buildScopeKey(strategyId, marketKey);

      return {
        transitionsByScope: {
          ...state.transitionsByScope,
          [scopeKey]: {
            marketId,
            startedAt: Date.now(),
            firstLiveAt: null,
          },
        },
      };
    }),
  markTransitionLive: (strategyId, marketKey, marketId) =>
    set((state) => {
      const scopeKey = buildScopeKey(strategyId, marketKey);
      const currentTransition = state.transitionsByScope[scopeKey];

      if (!currentTransition || currentTransition.marketId !== marketId || currentTransition.firstLiveAt !== null) {
        return state;
      }

      return {
        transitionsByScope: {
          ...state.transitionsByScope,
          [scopeKey]: {
            ...currentTransition,
            firstLiveAt: Date.now(),
          },
        },
      };
    }),
  clearEntries: () => set({ entriesByTokenId: {}, transitionsByScope: {} }),
}));

