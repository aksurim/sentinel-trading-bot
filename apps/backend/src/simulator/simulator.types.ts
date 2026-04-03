export type SimulatorTradeSide = 'BUY' | 'SELL';
export type SimulatorExitReason = 'TP' | 'SL' | 'TIMEOUT' | 'MANUAL';

export interface SimulatorTrade {
  id: string;
  positionId: string;
  accountId: string;
  side: SimulatorTradeSide;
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
  exitReason: SimulatorExitReason | null;
  balanceBeforeUsdc: number;
  balanceAfterUsdc: number;

  // Compatibilidade legada (não usar para novos relatórios)
  price?: number;
  quantity?: number;
  realizedPnlUsdc?: number | null;
  createdAt: number;
}

export interface SimulatorPosition {
  positionId: string;
  marketId: string;
  tokenId: string;
  outcomeSide: 'UP' | 'DOWN';
  entryPrice: number;
  stakeUsdc: number;
  shares: number;
  openedAt: number;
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
  exitReason: SimulatorExitReason;
  buyTradeId: string;
  sellTradeId: string;
}

export interface SimulatorState {
  accountId: string;
  enabled: boolean;
  initialBalanceUsdc: number;
  maxStakeUsdc: number;
  balanceUsdc: number;
  openPosition: SimulatorPosition | null;
  totalTradesCount: number;
  buyTradesCount: number;
  sellTradesCount: number;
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

  // Compatibilidade legada
  realizedPnlUsdc: number;

  matchedPositions: SimulatorMatchedPosition[];
  trades: SimulatorTrade[];
}

