import { create } from 'zustand';

export interface SimulatorTrade {
  id: string;
  positionId: string;
  side: 'BUY' | 'SELL';
  outcomeSide: 'UP' | 'DOWN';
  marketId: string;
  tokenId: string;
  entryPrice: number;
  exitPrice: number | null;
  stakeUsdc: number;
  shares: number;
  grossPnlUsdc: number | null;
  feesUsdc: number | null;
  netPnlUsdc: number | null;
  exitReason: 'TP' | 'SL' | 'TIMEOUT' | 'MANUAL' | null;
  balanceBeforeUsdc: number;
  balanceAfterUsdc: number;
  price?: number;
  quantity?: number;
  realizedPnlUsdc?: number | null;
  createdAt: number;
}

export interface SimulatorMatchedPosition {
  positionId: string;
  marketId: string;
  tokenId: string;
  outcomeSide: 'UP' | 'DOWN';
  buyAt: number;
  sellAt: number;
  holdMs: number;
  entryPrice: number;
  exitPrice: number;
  stakeUsdc: number;
  shares: number;
  grossPnlUsdc: number;
  feesUsdc: number;
  netPnlUsdc: number;
  exitReason: 'TP' | 'SL' | 'TIMEOUT' | 'MANUAL';
  buyTradeId: string;
  sellTradeId: string;
}

export interface SimulatorSummary {
  accountId: string;
  enabled: boolean;
  initialBalanceUsdc: number;
  maxStakeUsdc: number;
  balanceUsdc: number;
  openPosition: {
    positionId: string;
    marketId: string;
    tokenId: string;
    outcomeSide: 'UP' | 'DOWN';
    entryPrice: number;
    stakeUsdc: number;
    shares: number;
    openedAt: number;
  } | null;
  totalTrades: number;
  displayedTrades: number;
  buyCount: number;
  sellCount: number;
  totalClosedPositions: number;
  winningPositions: number;
  losingPositions: number;
  winRatePct: number;
  grossPnlUsdc: number;
  feesUsdc: number;
  netPnlUsdc: number;
  realizedPnlUsdc: number;
  matchedPositions: SimulatorMatchedPosition[];
  trades: SimulatorTrade[];
}

interface SimulatorStoreState {
  summary: SimulatorSummary | null;
  loading: boolean;
  error: string | null;
  setSummary: (summary: SimulatorSummary | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

export const useSimulatorStore = create<SimulatorStoreState>((set) => ({
  summary: null,
  loading: false,
  error: null,
  setSummary: (summary) => set({ summary }),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  reset: () => set({ summary: null, loading: false, error: null }),
}));

