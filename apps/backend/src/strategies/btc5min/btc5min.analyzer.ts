import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClobService, OrderBookLevel } from '../../polymarket/clob.service';
import { RedisService } from '../../redis/redis.service';

type SignalDirection = 'UP' | 'DOWN' | 'SKIP';

interface SignalResult {
  direction: SignalDirection;
  strength: number;
  reason: string;
  metadata?: Record<string, unknown>;
}

interface Signal4Result {
  strength: number;
  confidenceMultiplier: number;
  shouldSkip: boolean;
  reason: string;
  metadata?: Record<string, unknown>;
}

interface MarketContext {
  marketId: string;
  yesTokenId: string;
  noTokenId: string;
  endsAt: string;
  startsAt?: string;
  referencePrice?: number;
}

interface BinanceKlineRow {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

interface AnalyzeSignalsView {
  lagArbitrage: SignalResult;
  momentumTecnico: SignalResult;
  orderbookImbalance: SignalResult;
  tempoRestante: Signal4Result;
}

export interface AnalyzeResult {
  direction: SignalDirection;
  confidence: number;
  signals: AnalyzeSignalsView;
  tokenPriceFilterApplied?: {
    multiplier: number;
    shouldSkip: boolean;
    reason?: string;
    tokenPrice?: number;
  };
}

interface GammaMarketLike {
  id?: string | number;
  clobTokenIds?: string;
  outcomes?: string;
  endDate?: string;
  startDate?: string;
  createdAt?: string;
  reference_price?: string | number;
  referencePrice?: string | number;
}

interface GammaEventLike {
  markets?: GammaMarketLike[];
}

interface CachedMarketContext {
  context: MarketContext;
  cachedAt: number;
}

@Injectable()
export class Btc5minAnalyzer {
  private readonly logger = new Logger(Btc5minAnalyzer.name);
  private readonly gammaApiBaseUrl: string;
  private readonly binanceRestBaseUrl: string;
  private readonly marketContextCache = new Map<string, CachedMarketContext>();

  private static readonly MARKET_CACHE_TTL_MS = 30_000;
  private static readonly SIGNAL_1_WEIGHT = 0.4;
  private static readonly SIGNAL_2_WEIGHT = 0.3;
  private static readonly SIGNAL_3_WEIGHT = 0.2;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly clobService: ClobService,
  ) {
    this.gammaApiBaseUrl =
      this.configService.get<string>('polymarket.gammaApi') ?? 'https://gamma-api.polymarket.com';
    this.binanceRestBaseUrl = 'https://api.binance.com';
  }

  async analyze(marketInput: string | MarketContext): Promise<AnalyzeResult> {
    const marketContext = await this.resolveAnalyzeContext(marketInput);
    if (!marketContext) {
      const marketIdForLog =
        typeof marketInput === 'string'
          ? marketInput.trim()
          : this.normalizeMarketId(marketInput.marketId) ?? 'n/a';
      return this.skipResult(`Contexto de mercado nao encontrado para marketId=${marketIdForLog}.`);
    }

    const signal4 = this.calculateSignal4(marketContext.endsAt);
    if (signal4.shouldSkip) {
      return {
        direction: 'SKIP',
        confidence: 0,
        signals: {
          lagArbitrage: this.emptySignal('SKIP por regra de tempo restante.'),
          momentumTecnico: this.emptySignal('SKIP por regra de tempo restante.'),
          orderbookImbalance: this.emptySignal('SKIP por regra de tempo restante.'),
          tempoRestante: signal4,
        },
      };
    }

    const [signal1, signal2, signal3] = await Promise.all([
      this.calculateSignal1(marketContext),
      this.calculateSignal2(),
      this.calculateSignal3(marketContext.yesTokenId),
    ]);

    // ===== VERIFICAÇÃO CRÍTICA: Signal1 é forçadamente crítico =====
    // Se signal1 retorna SKIP (ex: lag:viable=false), análise DEVE retornar SKIP
    // mesmo que outros sinais sejam favoráveis
    if (signal1.direction === 'SKIP') {
      return {
        direction: 'SKIP',
        confidence: 0,
        signals: {
          lagArbitrage: signal1,
          momentumTecnico: signal2,
          orderbookImbalance: signal3,
          tempoRestante: signal4,
        },
      };
    }

    const directionalSignals = [
      { signal: signal1, weight: Btc5minAnalyzer.SIGNAL_1_WEIGHT },
      { signal: signal2, weight: Btc5minAnalyzer.SIGNAL_2_WEIGHT },
      { signal: signal3, weight: Btc5minAnalyzer.SIGNAL_3_WEIGHT },
    ];

    let signedScore = 0;
    let activeWeight = 0;

    for (const item of directionalSignals) {
      if (item.signal.direction === 'SKIP' || item.signal.strength <= 0) {
        continue;
      }

      const side = item.signal.direction === 'UP' ? 1 : -1;
      signedScore += side * item.weight * this.clamp01(item.signal.strength);
      activeWeight += item.weight;
    }

    if (activeWeight === 0) {
      return {
        direction: 'SKIP',
        confidence: 0,
        signals: {
          lagArbitrage: signal1,
          momentumTecnico: signal2,
          orderbookImbalance: signal3,
          tempoRestante: signal4,
        },
      };
    }

    const normalizedScore = signedScore / activeWeight;
    const direction: SignalDirection =
      Math.abs(normalizedScore) < 0.05 ? 'SKIP' : normalizedScore > 0 ? 'UP' : 'DOWN';

    let baseConfidence = Math.abs(normalizedScore);

    // ===== NOVO: Filtro de Preço do Token (Late Entry Filter) =====
    const tokenPriceFilter = await this.applyTokenPriceFilter(direction, marketContext.yesTokenId);
    baseConfidence = this.clamp01(baseConfidence * tokenPriceFilter.multiplier);

    const confidence =
      direction === 'SKIP' || tokenPriceFilter.shouldSkip ? 0 : this.clamp01(baseConfidence * signal4.confidenceMultiplier);

    return {
      direction: tokenPriceFilter.shouldSkip ? 'SKIP' : direction,
      confidence,
      signals: {
        lagArbitrage: signal1,
        momentumTecnico: signal2,
        orderbookImbalance: signal3,
        tempoRestante: signal4,
      },
      tokenPriceFilterApplied: tokenPriceFilter,
    };
  }

  private async resolveAnalyzeContext(marketInput: string | MarketContext): Promise<MarketContext | null> {
    if (typeof marketInput === 'string') {
      const trimmedMarketId = marketInput.trim();
      if (!trimmedMarketId) {
        return null;
      }

      return this.getMarketContext(trimmedMarketId);
    }

    const marketId = this.normalizeMarketId(marketInput.marketId);
    const yesTokenId = typeof marketInput.yesTokenId === 'string' ? marketInput.yesTokenId.trim() : '';
    const noTokenId = typeof marketInput.noTokenId === 'string' ? marketInput.noTokenId.trim() : '';
    const endsAt = typeof marketInput.endsAt === 'string' ? marketInput.endsAt.trim() : '';

    if (!marketId || !yesTokenId || !noTokenId || !endsAt) {
      return null;
    }

    const resolved: MarketContext = {
      marketId,
      yesTokenId,
      noTokenId,
      endsAt,
    };

    const cached = this.marketContextCache.get(marketId)?.context;

    if (typeof marketInput.startsAt === 'string' && marketInput.startsAt.trim().length > 0) {
      resolved.startsAt = marketInput.startsAt;
    } else if (cached?.startsAt) {
      resolved.startsAt = cached.startsAt;
    }

    if (typeof marketInput.referencePrice === 'number' && Number.isFinite(marketInput.referencePrice)) {
      resolved.referencePrice = marketInput.referencePrice;
    } else if (typeof cached?.referencePrice === 'number' && Number.isFinite(cached.referencePrice)) {
      resolved.referencePrice = cached.referencePrice;
    }

    this.marketContextCache.set(marketId, {
      context: resolved,
      cachedAt: Date.now(),
    });

    return resolved;
  }

  private async calculateSignal1(marketContext: MarketContext): Promise<SignalResult> {
    // ===== Verificação crítica: lag viável? =====
    const lagViableStr = await this.redisService.get('lag:viable');
    const lagViable = lagViableStr === 'true';

    if (!lagViable) {
      const lagCurrentRaw = await this.redisService.get('lag:current');
      const lagCurrentMs = this.parseRedisJsonNumber(lagCurrentRaw);
      const lagDiagnostic = await this.readLagDiagnostic();

      return {
        direction: 'SKIP',
        strength: 0,
        reason:
          lagDiagnostic?.reasonText ?? 'Latência insuficiente para entrada segura (lag:viable=false).',
        metadata: {
          lagViable,
          lagCurrentMs,
          reason: lagDiagnostic?.reasonCode ?? 'lag_abaixo_minimo_viavel',
          requiredLagMs: lagDiagnostic?.requiredLagMs ?? null,
          marketSlug: lagDiagnostic?.marketSlug ?? null,
        },
      };
    }

    // ===== Preço BTC ao vivo =====
    const livePriceValue = await this.redisService.get('btc:price:live');
    const livePrice = this.parseRedisJsonNumber(livePriceValue);

    if (!Number.isFinite(livePrice)) {
      return this.emptySignal('Preco BTC ao vivo indisponivel no Redis.');
    }

    // ===== Preço de referência do contrato =====
    const referencePrice = await this.resolveReferencePrice(marketContext);
    if (!Number.isFinite(referencePrice)) {
      return this.emptySignal('Preco de referencia do contrato indisponivel.');
    }

    // ===== Calcular delta =====
    const deltaPct = ((livePrice - referencePrice) / referencePrice) * 100;
    const deltaAbs = Math.abs(deltaPct);
    const threshold = this.getSignal1DeltaThresholdPct();

    if (deltaAbs < threshold) {
      return {
        direction: 'SKIP',
        strength: 0,
        reason: `Delta abaixo do limiar minimo de ${threshold.toFixed(3)}%.`,
        metadata: {
          livePrice,
          referencePrice,
          deltaPct,
          thresholdPct: threshold,
        },
      };
    }

    // ===== Calcular direção base =====
    const direction: SignalDirection = deltaPct > 0 ? 'UP' : 'DOWN';
    let strength = this.clamp01(deltaAbs / 0.5);

    // ===== Aplicar LAG MULTIPLIER =====
    // Quanto mais margem de tempo restante, maior a confiança
    const lagStatsStr = await this.redisService.get('lag:stats');
    let lagMultiplier = 1.0;
    if (lagStatsStr) {
      try {
        const lagStats = JSON.parse(lagStatsStr) as { current: number; max: number };
        // Se lag atual está perto do máximo histórico, mais confiança
        const lagRatio = Math.min(lagStats.current / Math.max(lagStats.max, 1000), 1.0);
        lagMultiplier = 0.8 + lagRatio * 0.2; // Range: 0.8 a 1.0
      } catch {
        // Manter multiplier padrão
      }
    }

    strength = this.clamp01(strength * lagMultiplier);

    // ===== Aplicar ORACLE BONUS =====
    // Se oracle provavelmente vai atualizar (probability > 0.5), +20% confiança
    const oracleDataStr = await this.redisService.get('oracle:update_probability');
    let oracleBonus = 0;
    if (oracleDataStr) {
      try {
        const oracleData = JSON.parse(oracleDataStr) as { probability: number };
        if (oracleData.probability > 0.5) {
          oracleBonus = 0.2; // +20%
        }
      } catch {
        // Manter bonus padrão
      }
    }

    strength = this.clamp01(strength + oracleBonus);

    return {
      direction,
      strength,
      reason: 'Movimento de lag detectado com validação de latência e oracle.',
      metadata: {
        livePrice,
        referencePrice,
        deltaPct,
        lagViable,
        lagMultiplier,
        oracleBonus,
        finalStrength: strength,
      },
    };
  }

  private async calculateSignal2(): Promise<SignalResult> {
    const candles = await this.fetchBinanceKlines(10);
    if (candles.length < 8) {
      return this.emptySignal('Candles insuficientes para momentum tecnico.');
    }

    const closes = candles.map((candle) => candle.close);
    const volumes = candles.map((candle) => candle.volume);

    const rsi7 = this.calculateRsi(closes, 7);
    const ema3 = this.calculateEma(closes, 3);
    const ema8 = this.calculateEma(closes, 8);

    if (!Number.isFinite(rsi7) || !Number.isFinite(ema3) || !Number.isFinite(ema8)) {
      return this.emptySignal('Indicadores RSI/EMA indisponiveis para momentum tecnico.');
    }

    const lastClose = closes[closes.length - 1];
    const prevClose = closes[closes.length - 2];
    const closeTwoCandlesAgo = closes[closes.length - 3];

    const lastMovePct = ((lastClose - prevClose) / prevClose) * 100;
    const twoCandleMovePct = ((lastClose - closeTwoCandlesAgo) / closeTwoCandlesAgo) * 100;

    const currentVolume = volumes[volumes.length - 1];
    const recentVolumes = volumes.slice(Math.max(0, volumes.length - 6), volumes.length - 1);
    const avgRecentVolume = this.average(recentVolumes);
    const relativeVolume = avgRecentVolume > 0 ? currentVolume / avgRecentVolume : 1;

    let score = 0;

    // RSI
    if (rsi7 >= 65) {
      score += 0.3;
    } else if (rsi7 <= 35) {
      score -= 0.3;
    }

    // EMA cross
    if (ema3 > ema8) {
      score += 0.3;
    } else if (ema3 < ema8) {
      score -= 0.3;
    }

    // Últimos candles
    if (twoCandleMovePct >= 0.3) {
      score += 0.35;
    } else if (twoCandleMovePct <= -0.3) {
      score -= 0.35;
    }

    if (Math.abs(lastMovePct) >= 0.2) {
      score += lastMovePct > 0 ? 0.15 : -0.15;
    }

    // Confirmação por volume
    if (relativeVolume > 1.5) {
      score += score >= 0 ? 0.1 : -0.1;
    }

    const direction: SignalDirection =
      Math.abs(score) < 0.2 ? 'SKIP' : score > 0 ? 'UP' : 'DOWN';

    return {
      direction,
      strength: direction === 'SKIP' ? 0 : this.clamp01(Math.abs(score)),
      reason: 'Momentum tecnico calculado com RSI(7), EMA(3/8), volume relativo e candles recentes.',
      metadata: {
        rsi7,
        ema3,
        ema8,
        lastMovePct,
        twoCandleMovePct,
        relativeVolume,
      },
    };
  }

  private async calculateSignal3(yesTokenId: string): Promise<SignalResult> {
    if (!yesTokenId.trim()) {
      return this.emptySignal('Token YES nao informado para imbalance.');
    }

    try {
      const book = await this.clobService.getOrderBook(yesTokenId);
      const bidPressure = this.sumTopLevels(book.bids, 5);
      const askPressure = this.sumTopLevels(book.asks, 5);
      const total = bidPressure + askPressure;

      if (total <= 0) {
        return this.emptySignal('Orderbook sem liquidez suficiente para imbalance.');
      }

      const bidRatio = bidPressure / total;
      const askRatio = askPressure / total;

      if (bidRatio >= 0.6) {
        return {
          direction: 'UP',
          strength: this.clamp01((bidRatio - 0.5) / 0.5),
          reason: 'Imbalance comprador detectado nos 5 melhores niveis.',
          metadata: {
            bidPressure,
            askPressure,
            bidRatio,
            askRatio,
          },
        };
      }

      if (askRatio >= 0.6) {
        return {
          direction: 'DOWN',
          strength: this.clamp01((askRatio - 0.5) / 0.5),
          reason: 'Imbalance vendedor detectado nos 5 melhores niveis.',
          metadata: {
            bidPressure,
            askPressure,
            bidRatio,
            askRatio,
          },
        };
      }

      return {
        direction: 'SKIP',
        strength: 0,
        reason: 'Imbalance neutro no orderbook.',
        metadata: {
          bidPressure,
          askPressure,
          bidRatio,
          askRatio,
        },
      };
    } catch (error) {
      this.logger.warn(
        `Falha ao calcular orderbook imbalance: ${error instanceof Error ? error.message : String(error)}`,
      );
      return this.emptySignal('Falha ao consultar orderbook para imbalance.');
    }
  }

  private calculateSignal4(endsAtIso: string): Signal4Result {
    const endsAtMs = Date.parse(endsAtIso);
    if (!Number.isFinite(endsAtMs)) {
      return {
        strength: 0,
        confidenceMultiplier: 0.8,
        shouldSkip: false,
        reason: 'Tempo restante invalido; aplicando multiplicador conservador.',
      };
    }

    const remainingSeconds = Math.floor((endsAtMs - Date.now()) / 1000);

    const minSecondsToEnter = this.getSignal4MinSecondsToEnter();

    if (remainingSeconds < minSecondsToEnter) {
      return {
        strength: 0,
        confidenceMultiplier: 0,
        shouldSkip: true,
        reason: `Menos de ${minSecondsToEnter} segundos restantes: nao entrar.`,
        metadata: { remainingSeconds, minSecondsToEnter },
      };
    }

    if (remainingSeconds < 180) {
      return {
        strength: 0.8,
        confidenceMultiplier: 0.8,
        shouldSkip: false,
        reason: 'Janela de 60-180s: reduzir confianca em 20%.',
        metadata: { remainingSeconds },
      };
    }

    if (remainingSeconds < 270) {
      return {
        strength: 1,
        confidenceMultiplier: 1,
        shouldSkip: false,
        reason: 'Janela ideal (180-270s).',
        metadata: { remainingSeconds },
      };
    }

    return {
      strength: 1,
      confidenceMultiplier: 1.1,
      shouldSkip: false,
      reason: 'Inicio do contrato (>270s): confianca maxima.',
      metadata: { remainingSeconds },
    };
  }

  private async getMarketContext(marketId: string): Promise<MarketContext | null> {
    const cached = this.marketContextCache.get(marketId);
    if (cached && Date.now() - cached.cachedAt < Btc5minAnalyzer.MARKET_CACHE_TTL_MS) {
      return cached.context;
    }

    const context = await this.fetchMarketContextFromGamma(marketId);
    if (!context) {
      return null;
    }

    this.marketContextCache.set(marketId, {
      context,
      cachedAt: Date.now(),
    });

    return context;
  }

  private async fetchMarketContextFromGamma(marketId: string): Promise<MarketContext | null> {
    const endpoint = `${this.gammaApiBaseUrl.replace(/\/$/, '')}/events?active=true&closed=false`;

    try {
      const response = await fetch(endpoint);
      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload)) {
        return null;
      }

      for (const eventEntry of payload) {
        if (!this.isGammaEventLike(eventEntry)) {
          continue;
        }

        for (const market of eventEntry.markets ?? []) {
          const gammaMarketId = this.normalizeMarketId(market.id);
          if (!gammaMarketId || gammaMarketId !== marketId) {
            continue;
          }

          const tokenIds = this.parseStringArray(market.clobTokenIds);
          if (tokenIds.length < 2) {
            return null;
          }

          const outcomes = this.parseStringArray(market.outcomes);
          const yesIndex = outcomes.findIndex((outcome) => outcome.toLowerCase() === 'yes');
          const noIndex = outcomes.findIndex((outcome) => outcome.toLowerCase() === 'no');

          const yesTokenId = yesIndex >= 0 ? tokenIds[yesIndex] : tokenIds[0];
          const noTokenId = noIndex >= 0 ? tokenIds[noIndex] : tokenIds[1];

          const endDate = market.endDate;
          if (!endDate) {
            return null;
          }

          const referencePrice = this.toFiniteNumber(market.reference_price ?? market.referencePrice);

          return {
            marketId: gammaMarketId,
            yesTokenId,
            noTokenId,
            endsAt: endDate,
            startsAt: market.startDate ?? market.createdAt,
            referencePrice,
          };
        }
      }

      return null;
    } catch (error) {
      this.logger.warn(
        `Falha ao buscar market context na Gamma API: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private async resolveReferencePrice(marketContext: MarketContext): Promise<number> {
    if (Number.isFinite(marketContext.referencePrice)) {
      return marketContext.referencePrice as number;
    }

    const freshContext = await this.fetchMarketContextFromGamma(marketContext.marketId);
    if (freshContext) {
      this.marketContextCache.set(marketContext.marketId, {
        context: freshContext,
        cachedAt: Date.now(),
      });

      if (Number.isFinite(freshContext.referencePrice)) {
        return freshContext.referencePrice as number;
      }

      if (!marketContext.startsAt && freshContext.startsAt) {
        marketContext.startsAt = freshContext.startsAt;
      }
    }

    if (!marketContext.startsAt) {
      return this.readLiveBtcPriceFallback();
    }

    const startsAtMs = Date.parse(marketContext.startsAt);
    if (!Number.isFinite(startsAtMs)) {
      return this.readLiveBtcPriceFallback();
    }

    const kline = await this.fetchOpenKlineAt(startsAtMs);
    if (kline && Number.isFinite(kline.open)) {
      return kline.open;
    }

    return this.readLiveBtcPriceFallback();
  }

  private async readLiveBtcPriceFallback(): Promise<number> {
    const livePriceRaw = await this.redisService.get('btc:price:live');
    return this.parseRedisJsonNumber(livePriceRaw);
  }

  private async fetchOpenKlineAt(startTimeMs: number): Promise<BinanceKlineRow | null> {
    const endpoint = `${this.binanceRestBaseUrl}/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=1&startTime=${startTimeMs}`;

    try {
      const response = await fetch(endpoint);
      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload) || payload.length === 0) {
        return null;
      }

      const row = this.parseKline(payload[0]);
      return row;
    } catch {
      return null;
    }
  }

  private async fetchBinanceKlines(limit: number): Promise<BinanceKlineRow[]> {
    const endpoint = `${this.binanceRestBaseUrl}/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=${limit}`;

    try {
      const response = await fetch(endpoint);
      if (!response.ok) {
        return [];
      }

      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload)) {
        return [];
      }

      const rows: BinanceKlineRow[] = [];
      for (const raw of payload) {
        const row = this.parseKline(raw);
        if (row) {
          rows.push(row);
        }
      }

      return rows;
    } catch {
      return [];
    }
  }

  private parseKline(raw: unknown): BinanceKlineRow | null {
    if (!Array.isArray(raw) || raw.length < 7) {
      return null;
    }

    const openTime = this.toFiniteNumber(raw[0]);
    const open = this.toFiniteNumber(raw[1]);
    const high = this.toFiniteNumber(raw[2]);
    const low = this.toFiniteNumber(raw[3]);
    const close = this.toFiniteNumber(raw[4]);
    const volume = this.toFiniteNumber(raw[5]);
    const closeTime = this.toFiniteNumber(raw[6]);

    if (
      !Number.isFinite(openTime) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      !Number.isFinite(volume) ||
      !Number.isFinite(closeTime)
    ) {
      return null;
    }

    return {
      openTime,
      open,
      high,
      low,
      close,
      volume,
      closeTime,
    };
  }

  private calculateRsi(closes: number[], period: number): number {
    if (closes.length < period + 1) {
      return Number.NaN;
    }

    let gains = 0;
    let losses = 0;

    for (let i = closes.length - period; i < closes.length; i += 1) {
      const change = closes[i] - closes[i - 1];
      if (change >= 0) {
        gains += change;
      } else {
        losses += Math.abs(change);
      }
    }

    const avgGain = gains / period;
    const avgLoss = losses / period;

    if (avgLoss === 0) {
      return avgGain === 0 ? 50 : 100;
    }

    const rs = avgGain / avgLoss;
    return 100 - 100 / (1 + rs);
  }

  private calculateEma(closes: number[], period: number): number {
    if (closes.length < period) {
      return Number.NaN;
    }

    const multiplier = 2 / (period + 1);
    let ema = this.average(closes.slice(0, period));

    for (let i = period; i < closes.length; i += 1) {
      ema = closes[i] * multiplier + ema * (1 - multiplier);
    }

    return ema;
  }

  private sumTopLevels(levels: OrderBookLevel[], topN: number): number {
    return levels
      .slice(0, topN)
      .map((level) => this.toFiniteNumber(level.size))
      .filter((value) => Number.isFinite(value))
      .reduce((sum, value) => sum + value, 0);
  }

  private parseRedisJsonNumber(value: string | null): number {
    if (!value) {
      return Number.NaN;
    }

    try {
      const parsed = JSON.parse(value) as unknown;
      return this.toFiniteNumber(parsed);
    } catch {
      return Number.NaN;
    }
  }

  private parseStringArray(value: unknown): string[] {
    if (Array.isArray(value)) {
      return value.filter((entry): entry is string => typeof entry === 'string');
    }

    if (typeof value !== 'string' || value.trim().length === 0) {
      return [];
    }

    try {
      const parsed = JSON.parse(value) as unknown;
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed.filter((entry): entry is string => typeof entry === 'string');
    } catch {
      return [];
    }
  }

  private toFiniteNumber(value: unknown): number {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : Number.NaN;
    }

    if (typeof value === 'string') {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : Number.NaN;
    }

    return Number.NaN;
  }

  private normalizeMarketId(value: unknown): string | null {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }

    return null;
  }

  private getSignal1DeltaThresholdPct(): number {
    const isDryRun = this.configService.get<boolean>('executor.dryRun') === true;
    const key = isDryRun
      ? 'btc5min.signal1DeltaThresholdPctDryRun'
      : 'btc5min.signal1DeltaThresholdPct';
    const fallback = isDryRun ? 0.01 : 0.15;
    const value = this.configService.get<number>(key);

    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value;
    }

    return fallback;
  }

  private getSignal4MinSecondsToEnter(): number {
    const isDryRun = this.configService.get<boolean>('executor.dryRun') === true;
    const key = isDryRun
      ? 'btc5min.signal4MinSecondsToEnterDryRun'
      : 'btc5min.signal4MinSecondsToEnter';
    const fallback = isDryRun ? 5 : 60;
    const value = this.configService.get<number>(key);

    if (typeof value === 'number' && Number.isFinite(value) && value >= 1) {
      return Math.round(value);
    }

    return fallback;
  }

  private average(values: number[]): number {
    if (values.length === 0) {
      return 0;
    }

    const sum = values.reduce((acc, value) => acc + value, 0);
    return sum / values.length;
  }

  private clamp01(value: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }

    if (value < 0) {
      return 0;
    }

    if (value > 1) {
      return 1;
    }

    return value;
  }

  private async readLagDiagnostic(): Promise<{
    reasonCode: string;
    reasonText: string;
    requiredLagMs: number | null;
    marketSlug: string | null;
  } | null> {
    const raw = await this.redisService.get('lag:diagnostic');
    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as {
        reason?: unknown;
        requiredLagMs?: unknown;
        marketSlug?: unknown;
      };

      const reasonCode = typeof parsed.reason === 'string' ? parsed.reason : 'lag_indisponivel';
      const requiredLagMs =
        typeof parsed.requiredLagMs === 'number' && Number.isFinite(parsed.requiredLagMs)
          ? parsed.requiredLagMs
          : null;
      const marketSlug = typeof parsed.marketSlug === 'string' ? parsed.marketSlug : null;

      const reasonText = requiredLagMs
        ? `Latência não viável (${reasonCode}). Requer >= ${requiredLagMs}ms.`
        : `Latência não viável (${reasonCode}).`;

      return {
        reasonCode,
        reasonText,
        requiredLagMs,
        marketSlug,
      };
    } catch {
      return null;
    }
  }

  private emptySignal(reason: string): SignalResult {
    return {
      direction: 'SKIP',
      strength: 0,
      reason,
    };
  }

  private skipResult(reason: string): AnalyzeResult {
    return {
      direction: 'SKIP',
      confidence: 0,
      signals: {
        lagArbitrage: this.emptySignal(reason),
        momentumTecnico: this.emptySignal(reason),
        orderbookImbalance: this.emptySignal(reason),
        tempoRestante: {
          shouldSkip: true,
          confidenceMultiplier: 0,
          strength: 0,
          reason,
        },
      },
    };
  }

  /**
   * Filtro de Preço do Token (Late Entry Filter)
   * 
   * Ajusta confiança baseado no preço atual do token YES:
   * - Token YES > $0.80 E direção UP → boost +15% na confiança
   * - Token YES < $0.20 E direção DOWN → boost +15% na confiança
   * - Token entre $0.40 e $0.60 → penalidade -10% na confiança
   */
  private async applyTokenPriceFilter(
    direction: SignalDirection,
    yesTokenId: string,
  ): Promise<{
    multiplier: number;
    shouldSkip: boolean;
    reason?: string;
    tokenPrice?: number;
  }> {
    try {
      const orderBook = await this.clobService.getOrderBook(yesTokenId);
      if (!orderBook || !orderBook.bids || orderBook.bids.length === 0) {
        // Sem orderbook, não aplicar filtro (multiplier = 1.0)
        return { multiplier: 1.0, shouldSkip: false };
      }

      const tokenPrice = Number.parseFloat(orderBook.bids[0].price);
      if (!Number.isFinite(tokenPrice) || tokenPrice <= 0) {
        return { multiplier: 1.0, shouldSkip: false };
      }

      // Aplicar filtros
      if (tokenPrice > 0.80 && direction === 'UP') {
        // Token caro em UP → melhor entrada
        return {
          multiplier: 1.15, // +15%
          shouldSkip: false,
          reason: `Token YES @ $${tokenPrice.toFixed(2)} + dirção UP → +15% boost`,
          tokenPrice,
        };
      }

      if (tokenPrice < 0.20 && direction === 'DOWN') {
        // Token barato em DOWN → melhor entrada
        return {
          multiplier: 1.15, // +15%
          shouldSkip: false,
          reason: `Token YES @ $${tokenPrice.toFixed(2)} + direção DOWN → +15% boost`,
          tokenPrice,
        };
      }

      if (tokenPrice >= 0.40 && tokenPrice <= 0.60) {
        // Token no meio → zona de incerteza
        return {
          multiplier: 0.90, // -10%
          shouldSkip: false,
          reason: `Token YES @ $${tokenPrice.toFixed(2)} na zona neutra → -10% penalidade`,
          tokenPrice,
        };
      }

      // Nenhum filtro se aplica
      return { multiplier: 1.0, shouldSkip: false, tokenPrice };
    } catch (error) {
      this.logger.warn(`Erro ao aplicar filtro de preço do token: ${error.message}`);
      return { multiplier: 1.0, shouldSkip: false };
    }
  }

  private isGammaEventLike(value: unknown): value is GammaEventLike {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;
    if (record.markets === undefined) {
      return false;
    }

    return Array.isArray(record.markets);
  }
}

