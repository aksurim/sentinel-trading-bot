import { create } from 'zustand';

export interface SimulatorTrade {
  id: string;
  side: 'BUY' | 'SELL';
  outcomeSide: 'UP' | 'DOWN';
  marketId: string;
  tokenId: string;
  stakeUsdc: number;
  price: number;
  quantity: number;
  realizedPnlUsdc: number | null;
  balanceAfterUsdc: number;
  createdAt: number;
}

export interface SimulatorSummary {
  accountId: string;
  enabled: boolean;
  initialBalanceUsdc: number;
  maxStakeUsdc: number;
  balanceUsdc: number;
  openPosition: {
    marketId: string;
    tokenId: string;
    outcomeSide: 'UP' | 'DOWN';
    entryPrice: number;
    stakeUsdc: number;
    quantity: number;
    openedAt: number;
  } | null;
  totalTrades: number;
  buyCount: number;
  sellCount: number;
  realizedPnlUsdc: number;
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

