export interface StrategyConfig {
  accountId: string;
  strategyId: string;
  marketKey: string | null;
  source: 'db' | 'env';
  isEnabled: boolean;
  minConfidence: number;
  maxPositionUsdc: number;
  maxDailyLossUsdc: number;
  maxOpenPositions: number;
  arbMinProfitPct: number;
  exitStopGainPrice: number;
  exitStopGainDelta: number;
  exitStopLossDelta: number;
  exitBtcReversalPct: number;
  exitMinSecondsRemaining: number;
  extraConfig: Record<string, unknown>;
}

export interface StrategyConfigUpdateInput {
  strategyId: string;
  marketKey?: string;
  isEnabled?: boolean;
  minConfidence?: number;
  maxPositionUsdc?: number;
  maxDailyLossUsdc?: number;
  maxOpenPositions?: number;
  arbMinProfitPct?: number;
  exitStopGainPrice?: number;
  exitStopGainDelta?: number;
  exitStopLossDelta?: number;
  exitBtcReversalPct?: number;
  exitMinSecondsRemaining?: number;
  extraConfig?: Record<string, unknown>;
}

