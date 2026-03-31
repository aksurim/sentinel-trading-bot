import { Injectable } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';
import { Btc5mBrainDecision, Btc5mBrainSignalContext } from './btc5min-brain.types';

interface ActiveBtc5minMarket {
  marketId: string;
  yesTokenId: string;
  noTokenId: string;
  endsAt: string;
}

interface WindowSnapshot {
  marketId: string;
  slug: string;
  marketStartTs: number;
  marketEndTs: number;
  currentPricePolymarket: number | null;
  priceToBeatPolymarket: number | null;
  deltaPolymarket: number | null;
  currentPriceBinance: number | null;
  priceToBeatBinance: number | null;
  deltaBinance: number | null;
  isWindowReady: boolean;
  blockedReason: 'AGUARDANDO_NOVA_JANELA' | 'AGUARDANDO_CAPTURA_BEAT' | null;
}

interface OrderbookEntry {
  tokenId: string;
  spread: string;
  imbalancePct: number;
}

interface OrderbookSnapshot {
  marketId: string;
  entries: OrderbookEntry[];
}

@Injectable()
export class Btc5minBrainAnalyzerService {
  private static readonly WINDOW_START_SECONDS = 240;
  private static readonly WINDOW_STOP_SECONDS = 75;
  //8
  private static readonly ENTRY_GAP_CANDIDATE = 10;
  //12
  private static readonly ENTRY_GAP_STRONG = 15;
  //0.02
  private static readonly ENTRY_SPREAD_MAX = 0.04;
  private static readonly ENTRY_IMBALANCE_MIN_ABS = 8;
  //2
  private static readonly ENTRY_CONFIRM_TICKS = 5;

  private readonly consistencyMap = new Map<string, number>();

  constructor(private readonly redisService: RedisService) {}

  async analyze(market: ActiveBtc5minMarket): Promise<Btc5mBrainDecision> {
    const [windowRaw, orderbookRaw] = await Promise.all([
      this.redisService.get('btc5m:window:live'),
      this.redisService.get('btc5m:orderbook:live'),
    ]);

    const windowSnapshot = this.parseWindowSnapshot(windowRaw);
    if (!windowSnapshot || windowSnapshot.marketId !== market.marketId) {
      return this.holdDecision(
        this.buildContextFallback(market.marketId),
        'Janela BTC5m indisponivel para este mercado.',
      );
    }

    const now = Date.now();
    const secondsRemaining = Math.max(0, Math.floor((windowSnapshot.marketEndTs - now) / 1000));
    const deltaGap =
      windowSnapshot.deltaBinance !== null && windowSnapshot.deltaPolymarket !== null
        ? windowSnapshot.deltaBinance - windowSnapshot.deltaPolymarket
        : null;
    const gapAbs = deltaGap !== null ? Math.abs(deltaGap) : null;

    const orderbook = this.parseOrderbookSnapshot(orderbookRaw, windowSnapshot.marketId);
    const spreadAvg = this.computeSpreadAvg(orderbook.entries);
    const imbalanceAvg = this.computeImbalanceAvg(orderbook.entries);

    const context: Btc5mBrainSignalContext = {
      marketId: windowSnapshot.marketId,
      slug: windowSnapshot.slug,
      marketStartTs: windowSnapshot.marketStartTs,
      marketEndTs: windowSnapshot.marketEndTs,
      secondsRemaining,
      currentPricePolymarket: windowSnapshot.currentPricePolymarket,
      priceToBeatPolymarket: windowSnapshot.priceToBeatPolymarket,
      deltaPolymarket: windowSnapshot.deltaPolymarket,
      currentPriceBinance: windowSnapshot.currentPriceBinance,
      priceToBeatBinance: windowSnapshot.priceToBeatBinance,
      deltaBinance: windowSnapshot.deltaBinance,
      deltaGap,
      gapAbs,
      isWindowReady: windowSnapshot.isWindowReady,
      blockedReason: windowSnapshot.blockedReason,
      spreadAvg,
      imbalanceAvg,
    };

    const inTradeWindow =
      secondsRemaining <= Btc5minBrainAnalyzerService.WINDOW_START_SECONDS &&
      secondsRemaining >= Btc5minBrainAnalyzerService.WINDOW_STOP_SECONDS;

    if (!inTradeWindow) {
      this.resetConsistency(windowSnapshot.marketId);
      return this.holdDecision(context, 'Fora da janela operacional (4:00 ate 1:15).', {
        inTradeWindow,
      });
    }

    if (!windowSnapshot.isWindowReady || windowSnapshot.blockedReason !== null) {
      this.resetConsistency(windowSnapshot.marketId);
      return this.holdDecision(context, 'Janela ainda nao pronta para operar.', {
        inTradeWindow,
      });
    }

    if (gapAbs === null) {
      this.resetConsistency(windowSnapshot.marketId);
      return this.holdDecision(context, 'Gap de delta indisponivel.', {
        inTradeWindow,
      });
    }

    if (spreadAvg === null || spreadAvg > Btc5minBrainAnalyzerService.ENTRY_SPREAD_MAX) {
      this.resetConsistency(windowSnapshot.marketId);
      return this.holdDecision(context, 'Spread medio acima do limite operacional.', {
        inTradeWindow,
      });
    }

    if (deltaGap === null || deltaGap === 0) {
      this.resetConsistency(windowSnapshot.marketId);
      return this.holdDecision(context, 'Sem direcao de gap suficiente.', {
        inTradeWindow,
      });
    }

    const desiredAction = deltaGap > 0 ? 'ENTER_BUY_YES' : 'ENTER_BUY_NO';
    const imbalanceAligned =
      desiredAction === 'ENTER_BUY_YES'
        ? imbalanceAvg >= Btc5minBrainAnalyzerService.ENTRY_IMBALANCE_MIN_ABS
        : imbalanceAvg <= -Btc5minBrainAnalyzerService.ENTRY_IMBALANCE_MIN_ABS;

    if (!imbalanceAligned) {
      this.resetConsistency(windowSnapshot.marketId);
      return this.holdDecision(context, 'Orderbook desalinhado com direcao esperada.', {
        inTradeWindow,
        orderbookAligned: false,
      });
    }

    let entryTier: 'CANDIDATE' | 'STRONG' | null = null;
    if (gapAbs >= Btc5minBrainAnalyzerService.ENTRY_GAP_STRONG) {
      entryTier = 'STRONG';
    } else if (gapAbs >= Btc5minBrainAnalyzerService.ENTRY_GAP_CANDIDATE) {
      entryTier = 'CANDIDATE';
    }

    if (!entryTier) {
      this.resetConsistency(windowSnapshot.marketId);
      return this.holdDecision(context, 'Gap abaixo do limiar de entrada.', {
        inTradeWindow,
      });
    }

    const consistencyKey = `${windowSnapshot.marketId}:${desiredAction}`;
    const consistencyTicks = (this.consistencyMap.get(consistencyKey) ?? 0) + 1;
    this.consistencyMap.set(consistencyKey, consistencyTicks);

    if (consistencyTicks < Btc5minBrainAnalyzerService.ENTRY_CONFIRM_TICKS) {
      return this.holdDecision(context, 'Aguardando confirmacao de consistencia do gatilho.', {
        entryTier,
        consistencyTicks,
        inTradeWindow,
      });
    }

    this.resetConsistency(windowSnapshot.marketId);

    const confidence = entryTier === 'STRONG' ? 0.82 : 0.72;
    const reason =
      entryTier === 'STRONG'
        ? 'Entrada forte: gap de delta elevado com orderbook alinhado.'
        : 'Entrada candidata: gap de delta valido com orderbook alinhado.';

    return {
      action: desiredAction,
      confidence,
      reason,
      context,
      metadata: {
        entryTier,
        consistencyTicks,
        requiredConsistencyTicks: Btc5minBrainAnalyzerService.ENTRY_CONFIRM_TICKS,
        orderbookAligned: true,
        inTradeWindow,
      },
    };
  }

  private holdDecision(
    context: Btc5mBrainSignalContext,
    reason: string,
    metadata?: Partial<Btc5mBrainDecision['metadata']>,
  ): Btc5mBrainDecision {
    return {
      action: 'HOLD',
      confidence: 0,
      reason,
      context,
      metadata: {
        entryTier: metadata?.entryTier ?? null,
        consistencyTicks: metadata?.consistencyTicks ?? 0,
        requiredConsistencyTicks:
          metadata?.requiredConsistencyTicks ?? Btc5minBrainAnalyzerService.ENTRY_CONFIRM_TICKS,
        orderbookAligned: metadata?.orderbookAligned ?? false,
        inTradeWindow: metadata?.inTradeWindow ?? false,
      },
    };
  }

  private buildContextFallback(marketId: string): Btc5mBrainSignalContext {
    const now = Date.now();
    return {
      marketId,
      slug: 'n/a',
      marketStartTs: now,
      marketEndTs: now,
      secondsRemaining: 0,
      currentPricePolymarket: null,
      priceToBeatPolymarket: null,
      deltaPolymarket: null,
      currentPriceBinance: null,
      priceToBeatBinance: null,
      deltaBinance: null,
      deltaGap: null,
      gapAbs: null,
      isWindowReady: false,
      blockedReason: 'AGUARDANDO_CAPTURA_BEAT',
      spreadAvg: null,
      imbalanceAvg: null,
    };
  }

  private resetConsistency(marketId: string): void {
    for (const key of this.consistencyMap.keys()) {
      if (key.startsWith(`${marketId}:`)) {
        this.consistencyMap.delete(key);
      }
    }
  }

  private parseWindowSnapshot(raw: string | null): WindowSnapshot | null {
    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.marketId !== 'string' || typeof parsed.slug !== 'string') {
        return null;
      }

      return {
        marketId: parsed.marketId,
        slug: parsed.slug,
        marketStartTs: this.toFiniteNumber(parsed.marketStartTs) ?? Date.now(),
        marketEndTs: this.toFiniteNumber(parsed.marketEndTs) ?? Date.now(),
        currentPricePolymarket: this.toFiniteNumber(parsed.currentPricePolymarket),
        priceToBeatPolymarket: this.toFiniteNumber(parsed.priceToBeatPolymarket),
        deltaPolymarket: this.toFiniteNumber(parsed.deltaPolymarket),
        currentPriceBinance: this.toFiniteNumber(parsed.currentPriceBinance),
        priceToBeatBinance: this.toFiniteNumber(parsed.priceToBeatBinance),
        deltaBinance: this.toFiniteNumber(parsed.deltaBinance),
        isWindowReady: parsed.isWindowReady === true,
        blockedReason:
          parsed.blockedReason === 'AGUARDANDO_NOVA_JANELA' ||
          parsed.blockedReason === 'AGUARDANDO_CAPTURA_BEAT'
            ? parsed.blockedReason
            : null,
      };
    } catch {
      return null;
    }
  }

  private parseOrderbookSnapshot(raw: string | null, marketId: string): OrderbookSnapshot {
    if (!raw) {
      return { marketId, entries: [] };
    }

    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.marketId !== 'string' || !Array.isArray(parsed.entries)) {
        return { marketId, entries: [] };
      }

      if (parsed.marketId !== marketId) {
        return { marketId, entries: [] };
      }

      const entries = parsed.entries
        .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
        .map((entry) => ({
          tokenId: typeof entry.tokenId === 'string' ? entry.tokenId : '',
          spread: typeof entry.spread === 'string' ? entry.spread : '0',
          imbalancePct: this.toFiniteNumber(entry.imbalancePct) ?? 0,
        }))
        .filter((entry) => entry.tokenId.length > 0);

      return {
        marketId,
        entries,
      };
    } catch {
      return { marketId, entries: [] };
    }
  }

  private computeSpreadAvg(entries: OrderbookEntry[]): number | null {
    if (entries.length === 0) {
      return null;
    }

    const spreads = entries.map((entry) => this.toFiniteNumber(entry.spread)).filter((v): v is number => v !== null);
    if (spreads.length === 0) {
      return null;
    }

    return spreads.reduce((acc, value) => acc + value, 0) / spreads.length;
  }

  private computeImbalanceAvg(entries: OrderbookEntry[]): number {
    if (entries.length === 0) {
      return 0;
    }

    return entries.reduce((acc, entry) => acc + entry.imbalancePct, 0) / entries.length;
  }

  private toFiniteNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }
}

