export type BrainAction = 'HOLD' | 'ENTER_BUY_YES' | 'ENTER_BUY_NO';

export interface Btc5mBrainSignalContext {
  marketId: string;
  slug: string;
  marketStartTs: number;
  marketEndTs: number;
  secondsRemaining: number;
  currentPricePolymarket: number | null;
  priceToBeatPolymarket: number | null;
  deltaPolymarket: number | null;
  currentPriceBinance: number | null;
  priceToBeatBinance: number | null;
  deltaBinance: number | null;
  deltaGap: number | null;
  gapAbs: number | null;
  isWindowReady: boolean;
  blockedReason: 'AGUARDANDO_NOVA_JANELA' | 'AGUARDANDO_CAPTURA_BEAT' | null;
  spreadAvg: number | null;
  imbalanceAvg: number | null;
}

export interface Btc5mBrainDecision {
  action: BrainAction;
  confidence: number;
  reason: string;
  context: Btc5mBrainSignalContext;
  metadata: {
    entryTier: 'CANDIDATE' | 'STRONG' | null;
    consistencyTicks: number;
    requiredConsistencyTicks: number;
    orderbookAligned: boolean;
    inTradeWindow: boolean;
  };
}

