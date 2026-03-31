export type SimulatorTradeSide = 'BUY' | 'SELL';

export interface SimulatorTrade {
  id: string;
  accountId: string;
  side: SimulatorTradeSide;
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

export interface SimulatorPosition {
  marketId: string;
  tokenId: string;
  outcomeSide: 'UP' | 'DOWN';
  entryPrice: number;
  stakeUsdc: number;
  quantity: number;
  openedAt: number;
}

export interface SimulatorState {
  accountId: string;
  enabled: boolean;
  initialBalanceUsdc: number;
  maxStakeUsdc: number;
  balanceUsdc: number;
  openPosition: SimulatorPosition | null;
  updatedAt: number;
}

export interface SimulatorSummary {
  accountId: string;
  enabled: boolean;
  initialBalanceUsdc: number;
  maxStakeUsdc: number;
  balanceUsdc: number;
  openPosition: SimulatorPosition | null;
  totalTrades: number;
  buyCount: number;
  sellCount: number;
  realizedPnlUsdc: number;
  trades: SimulatorTrade[];
}

