import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClobService } from '../../polymarket/clob.service';
import { PolyStreamService } from '../../polymarket/poly-stream.service';
import { PolymarketWsService } from '../../polymarket/websocket.service';
import { RedisService } from '../../redis/redis.service';

interface GammaEventLike {
  slug?: string;
  markets?: GammaMarketLike[];
}

interface GammaMarketLike {
  id?: string;
  slug?: string;
  question?: string;
  clobTokenIds?: string;
  outcomes?: string;
  endDate?: string;
  active?: boolean;
  closed?: boolean;
}

interface ActiveLatencyMarket {
  marketId: string;
  marketSlug: string;
  yesTokenId: string;
  endsAt: string;
}

interface LagSamplePoint {
  binancePrice: number;
  midpoint: number;
  timestampMs: number;
}

export interface LatencyMeasurement {
  binanceTimestamp: number;
  polymarketTimestamp: number;
  lagMs: number;
  btcDeltaPct: number;
  marketSlug: string;
}

export interface LatencyStats {
  current: number;
  avg5min: number;
  avg1h: number;
  min: number;
  max: number;
  measurements: number;
  lastUpdated: number;
}

export interface LagDataView {
  isViable: boolean;
  currentLagMs: number;
  avgLagMs: number;
  executionBudgetMs: number;
  confidence: number;
}

@Injectable()
export class LatencyMonitorService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(LatencyMonitorService.name);
  private lastRecoverableLogAtMs = 0;
  private lastViabilityState: boolean | null = null;
  private lastViabilityLogAtMs = 0;
  private lastViableUntilMs = 0;

  private loopTimer: NodeJS.Timeout | null = null;
  private lastSample: LagSamplePoint | null = null;
  private activeMarketCache: { market: ActiveLatencyMarket; expiresAtMs: number } | null = null;
  private readonly measurements: LatencyMeasurement[] = [];
  private readonly recentBinanceDeltasPct: number[] = [];

  private sessionMinLagMs = Number.POSITIVE_INFINITY;
  private sessionMaxLagMs = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly clobService: ClobService,
    private readonly polyStreamService: PolyStreamService,
    private readonly polymarketWsService: PolymarketWsService,
    private readonly redisService: RedisService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.stop();
  }

  async getLagData(): Promise<LagDataView> {
    const rawCurrentLag = await this.redisService.get('lag:current');
    const currentLagMs = this.parseNumber(rawCurrentLag, 0);

    const rawStats = await this.redisService.get('lag:stats');
    const avgLagMs = this.safeReadAvgLag(rawStats, currentLagMs);

    const requiredLagMs = this.getRequiredLagMs();
    const executionBudgetMs = Math.max(0, Math.round(currentLagMs - requiredLagMs));
    const isViable = currentLagMs >= requiredLagMs;

    return {
      isViable,
      currentLagMs,
      avgLagMs,
      executionBudgetMs,
      confidence: this.clamp01(currentLagMs / 3000),
    };
  }

  private async start(): Promise<void> {
    if (this.loopTimer) {
      return;
    }

    this.logger.log('LatencyMonitorService iniciado.');
    await this.safeExecuteCycle();

    this.loopTimer = setInterval(() => {
      void this.safeExecuteCycle();
    }, this.getLoopIntervalMs());
  }

  private async stop(): Promise<void> {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }

    this.logger.log('LatencyMonitorService parado.');
  }

  private async safeExecuteCycle(): Promise<void> {
    try {
      await this.executeCycle();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);

      // Ignorar erro "Connection is closed" - normal durante shutdown
      if (message.includes('Connection is closed') || message.includes('ENOTCONN')) {
        this.logger.debug(`Ciclo de latencia interrompido: ${message}`);
        return;
      }

      this.logger.warn(`Ciclo de latencia falhou: ${message}`);
      try {
        await this.redisService.set('lag:viable', 'false', 10);
      } catch {
        // Redis pode estar desconectado - ignorar silenciosamente
      }
    }
  }

  private async safeRedisSet(key: string, value: string, ttlSeconds?: number): Promise<void> {
    try {
      await this.redisService.set(key, value, ttlSeconds);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes('Connection is closed') && !message.includes('ENOTCONN')) {
        this.logger.error(`Erro ao salvar ${key} no Redis: ${message}`);
      }
    }
  }

  private async executeCycle(): Promise<void> {
    const market = await this.getActiveMarket();
    if (!market) {
      await this.persistUnavailableLagState('sem_mercado_ativo');
      return;
    }

    const livePrice = await this.getLiveBtcPrice();
    if (!Number.isFinite(livePrice)) {
      await this.persistUnavailableLagState('btc_price_live_indisponivel', market.marketSlug);
      return;
    }

    let midpoint = await this.tryGetMidpoint(market.yesTokenId, market.marketSlug);
    if (!Number.isFinite(midpoint)) {
      midpoint = this.tryGetMidpointFromActiveWsSubscription(market.marketSlug);
    }

    if (!Number.isFinite(midpoint)) {
      this.activeMarketCache = null;
      await this.persistUnavailableLagState('midpoint_indisponivel', market.marketSlug);
      return;
    }
    const nowMs = Date.now();

    if (!this.lastSample) {
      this.lastSample = {
        binancePrice: livePrice,
        midpoint,
        timestampMs: nowMs,
      };

      await this.persistUnavailableLagState('warmup_primeira_amostra', market.marketSlug);
      return;
    }

    const previousSample = this.lastSample;
    this.lastSample = {
      binancePrice: livePrice,
      midpoint,
      timestampMs: nowMs,
    };

    const binanceDeltaPct = this.absoluteDeltaPct(previousSample.binancePrice, livePrice);
    const midpointDeltaPct = this.absoluteDeltaPct(previousSample.midpoint, midpoint);
    this.trackBinanceDelta(binanceDeltaPct);

    const minDivergencePct = this.getEffectiveMinDivergencePct();
    // O midpoint do token (0..1) pode oscilar em escala muito diferente do BTC spot.
    // Para o gate de viabilidade do Sinal 1, usamos a variação do BTC como proxy primário.
    const divergencePct = Math.max(0, binanceDeltaPct);

    if (binanceDeltaPct < minDivergencePct) {
      const lagMs = this.estimateResidualLagMs(binanceDeltaPct, minDivergencePct);
      await this.persistLagState(
        lagMs,
        market.marketSlug,
        binanceDeltaPct,
        midpointDeltaPct,
        minDivergencePct,
        nowMs,
      );
      return;
    }

    const lagMs = this.estimateLagMs(divergencePct, minDivergencePct);
    await this.persistLagState(
      lagMs,
      market.marketSlug,
      binanceDeltaPct,
      midpointDeltaPct,
      minDivergencePct,
      nowMs,
    );
  }

  private async persistLagState(
    lagMs: number,
    marketSlug: string,
    btcDeltaPct: number,
    midpointDeltaPct: number,
    minDivergencePct: number,
    nowMs: number,
  ): Promise<void> {
    const roundedLag = Math.max(0, Math.round(lagMs));

    const measurement: LatencyMeasurement = {
      binanceTimestamp: nowMs,
      polymarketTimestamp: nowMs,
      lagMs: roundedLag,
      btcDeltaPct,
      marketSlug,
    };

    this.measurements.push(measurement);
    this.trimMeasurementsToWindow();
    this.sessionMinLagMs = Math.min(this.sessionMinLagMs, roundedLag);
    this.sessionMaxLagMs = Math.max(this.sessionMaxLagMs, roundedLag);

    const stats = this.computeStats(nowMs, roundedLag);

    await this.safeRedisSet('lag:current', String(roundedLag), 60);
    await this.safeRedisSet('lag:stats', JSON.stringify(stats), 300);
    await this.safeRedisSet(
      'lag:history',
      JSON.stringify(this.measurements.slice(-this.getHistorySize())),
    );

    const requiredLagMs = this.getRequiredLagMs();
    const holdMs = this.getViableHoldMs();
    const currentlyViable = roundedLag >= requiredLagMs;
    if (currentlyViable && holdMs > 0) {
      this.lastViableUntilMs = nowMs + holdMs;
    }

    const isViable = currentlyViable || nowMs <= this.lastViableUntilMs;
    await this.safeRedisSet('lag:viable', isViable ? 'true' : 'false', 10);

    const diagnostic = {
      isViable,
      lagMs: roundedLag,
      requiredLagMs,
      reason: currentlyViable ? 'lag_viavel' : isViable ? 'lag_viavel_hold' : 'lag_abaixo_minimo',
      marketSlug,
      btcDeltaPct,
      midpointDeltaPct,
      minDivergencePct,
      configuredMinDivergencePct: this.getMinDivergencePct(),
      holdMs,
      updatedAt: nowMs,
    };

    await this.safeRedisSet('lag:diagnostic', JSON.stringify(diagnostic), 60);
    this.logLagViability(diagnostic);
  }

  private async persistUnavailableLagState(reason: string, marketSlug?: string): Promise<void> {
    const nowMs = Date.now();
    const requiredLagMs = this.getRequiredLagMs();

    await this.safeRedisSet('lag:current', '0', 60);
    await this.safeRedisSet('lag:viable', 'false', 10);

    const diagnostic = {
      isViable: false,
      lagMs: 0,
      requiredLagMs,
      reason,
      marketSlug: marketSlug ?? null,
      minDivergencePct: this.getMinDivergencePct(),
      updatedAt: nowMs,
    };

    await this.safeRedisSet('lag:diagnostic', JSON.stringify(diagnostic), 60);
    this.logLagViability(diagnostic);
  }

  private logLagViability(diagnostic: {
    isViable: boolean;
    lagMs: number;
    requiredLagMs: number;
    reason: string;
    marketSlug: string | null;
    btcDeltaPct?: number;
    midpointDeltaPct?: number;
  }): void {
    const nowMs = Date.now();
    const stateChanged = this.lastViabilityState === null || this.lastViabilityState !== diagnostic.isViable;
    if (!stateChanged && nowMs - this.lastViabilityLogAtMs < 60_000) {
      return;
    }

    this.lastViabilityState = diagnostic.isViable;
    this.lastViabilityLogAtMs = nowMs;

    const btcDelta =
      typeof diagnostic.btcDeltaPct === 'number' ? diagnostic.btcDeltaPct.toFixed(4) : 'n/a';
    const midpointDelta =
      typeof diagnostic.midpointDeltaPct === 'number'
        ? diagnostic.midpointDeltaPct.toFixed(4)
        : 'n/a';
    const market = diagnostic.marketSlug ?? 'n/a';

    this.logger.log(
      `[CEREBRO:redis] lag:viable=${diagnostic.isViable} lagMs=${diagnostic.lagMs} ` +
        `requiredLagMs=${diagnostic.requiredLagMs} btcDeltaPct=${btcDelta} ` +
        `midpointDeltaPct=${midpointDelta} reason=${diagnostic.reason} market=${market}`,
    );
  }

  private computeStats(nowMs: number, currentLagMs: number): LatencyStats {
    const last5MinFrom = nowMs - 5 * 60_000;
    const last1hFrom = nowMs - 60 * 60_000;

    const measurements5Min = this.measurements.filter(
      (measurement) => measurement.binanceTimestamp >= last5MinFrom,
    );
    const measurements1h = this.measurements.filter(
      (measurement) => measurement.binanceTimestamp >= last1hFrom,
    );

    const avg5min = this.averageLag(measurements5Min, currentLagMs);
    const avg1h = this.averageLag(measurements1h, currentLagMs);

    return {
      current: currentLagMs,
      avg5min,
      avg1h,
      min: Number.isFinite(this.sessionMinLagMs) ? this.sessionMinLagMs : currentLagMs,
      max: this.sessionMaxLagMs,
      measurements: this.measurements.length,
      lastUpdated: nowMs,
    };
  }

  private averageLag(list: LatencyMeasurement[], fallback: number): number {
    if (list.length === 0) {
      return fallback;
    }

    const total = list.reduce((sum, item) => sum + item.lagMs, 0);
    return Math.round(total / list.length);
  }

  private trimMeasurementsToWindow(): void {
    const historySize = this.getHistorySize();
    if (this.measurements.length > historySize) {
      this.measurements.splice(0, this.measurements.length - historySize);
    }
  }

  private estimateLagMs(divergencePct: number, minDivergencePct: number): number {
    const safeMinDivergence = Math.max(minDivergencePct, 0.001);
    const scaledLag = (divergencePct / safeMinDivergence) * this.getLoopIntervalMs();
    return Math.min(5000, Math.max(0, Math.round(scaledLag)));
  }

  private estimateResidualLagMs(binanceDeltaPct: number, minDivergencePct: number): number {
    const threshold = Math.max(minDivergencePct, 0.001);
    const intervalMs = this.getLoopIntervalMs();

    const binanceScaled = (Math.max(0, binanceDeltaPct) / threshold) * intervalMs;
    const residual = Math.max(0, binanceScaled);

    return Math.min(5000, Math.round(residual));
  }

  private trackBinanceDelta(binanceDeltaPct: number): void {
    if (!Number.isFinite(binanceDeltaPct) || binanceDeltaPct <= 0) {
      return;
    }

    this.recentBinanceDeltasPct.push(binanceDeltaPct);
    if (this.recentBinanceDeltasPct.length > 60) {
      this.recentBinanceDeltasPct.splice(0, this.recentBinanceDeltasPct.length - 60);
    }
  }

  private getEffectiveMinDivergencePct(): number {
    const configured = this.getMinDivergencePct();
    if (this.recentBinanceDeltasPct.length < 8) {
      return configured;
    }

    const avgRecentDelta =
      this.recentBinanceDeltasPct.reduce((sum, item) => sum + item, 0) /
      this.recentBinanceDeltasPct.length;
    const adaptiveFloor = Math.max(0.005, avgRecentDelta * 1.5);

    return Math.min(configured, adaptiveFloor);
  }

  private async getLiveBtcPrice(): Promise<number> {
    const rawValue = await this.redisService.get('btc:price:live');
    return this.parseNumber(rawValue, Number.NaN);
  }

  private async getActiveMarket(): Promise<ActiveLatencyMarket | null> {
    const streamStatus = this.polyStreamService.getStatus();
    if (
      streamStatus.currentMarketId &&
      streamStatus.currentMarketSlug &&
      streamStatus.subscribedAssets.length > 0
    ) {
      return {
        marketId: streamStatus.currentMarketId,
        marketSlug: streamStatus.currentMarketSlug,
        yesTokenId: streamStatus.subscribedAssets[0],
        endsAt: new Date(Date.now() + 60_000).toISOString(),
      };
    }

    const nowMs = Date.now();
    if (this.activeMarketCache && this.activeMarketCache.expiresAtMs > nowMs) {
      return this.activeMarketCache.market;
    }

    const market = await this.fetchFirstActiveBtc5minMarket();
    if (!market) {
      this.activeMarketCache = null;
      return null;
    }

    this.activeMarketCache = {
      market,
      expiresAtMs: nowMs + 15_000,
    };

    return market;
  }

  private async fetchFirstActiveBtc5minMarket(): Promise<ActiveLatencyMarket | null> {
    const gammaApi =
      this.configService.get<string>('polymarket.gammaApi') ?? 'https://gamma-api.polymarket.com';
    const endpoint = `${gammaApi.replace(/\/$/, '')}/events?active=true&closed=false`;

    const response = await fetch(endpoint);
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload)) {
      return null;
    }

    for (const eventEntry of payload) {
      const parsedEvent = this.parseGammaEvent(eventEntry);
      if (!parsedEvent) {
        continue;
      }

      const eventSlug = this.normalizeText(parsedEvent.slug ?? '');
      const eventLooksLikeBtc5min = this.isBtc5minText(eventSlug);

      for (const market of parsedEvent.markets ?? []) {
        if (market.closed === true || market.active === false) {
          continue;
        }

        const marketId = typeof market.id === 'string' ? market.id : '';
        if (!marketId) {
          continue;
        }

        const marketText = this.normalizeText(`${market.slug ?? ''} ${market.question ?? ''} ${eventSlug}`);
        if (!eventLooksLikeBtc5min && !this.isBtc5minText(marketText)) {
          continue;
        }

        const tokenIds = this.parseStringArray(market.clobTokenIds);
        if (tokenIds.length < 2) {
          continue;
        }

        const outcomes = this.parseStringArray(market.outcomes);
        const yesIndex = outcomes.findIndex((value) => value.toLowerCase() === 'yes');
        const yesTokenId = yesIndex >= 0 ? tokenIds[yesIndex] : tokenIds[0];
        const endsAt = typeof market.endDate === 'string' ? market.endDate : '';

        if (!yesTokenId || !endsAt) {
          continue;
        }

        return {
          marketId,
          marketSlug: market.slug ?? eventSlug ?? marketId,
          yesTokenId,
          endsAt,
        };
      }
    }

    return null;
  }

  private parseGammaEvent(value: unknown): GammaEventLike | null {
    if (!value || typeof value !== 'object') {
      return null;
    }

    return value as GammaEventLike;
  }

  private normalizeText(value: string): string {
    return value
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .toLowerCase();
  }

  private isBtc5minText(value: string): boolean {
    const hasBitcoinKeyword = value.includes('bitcoin') || value.includes('btc');
    const hasFiveMShortPattern = /\b5m\b/.test(value);
    const hasFiveMinuteKeyword =
      value.includes('5min') ||
      value.includes('5-min') ||
      value.includes('5 minute') ||
      value.includes('5 min') ||
      value.includes('5 minutes') ||
      hasFiveMShortPattern;

    return hasBitcoinKeyword && hasFiveMinuteKeyword;
  }

  private parseStringArray(raw: unknown): string[] {
    if (Array.isArray(raw)) {
      return raw.filter((item): item is string => typeof item === 'string');
    }

    if (typeof raw !== 'string' || !raw.trim()) {
      return [];
    }

    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      return [];
    }
  }

  private absoluteDeltaPct(previous: number, current: number): number {
    if (!Number.isFinite(previous) || !Number.isFinite(current) || previous === 0) {
      return 0;
    }

    return Math.abs(((current - previous) / previous) * 100);
  }

  private parseNumber(value: string | null, fallback: number): number {
    if (typeof value !== 'string' || !value.trim()) {
      return fallback;
    }

    try {
      const parsedJson = JSON.parse(value) as unknown;
      if (typeof parsedJson === 'number' && Number.isFinite(parsedJson)) {
        return parsedJson;
      }
    } catch {
      // ignora parse JSON e tenta número puro
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private safeReadAvgLag(rawStats: string | null, fallback: number): number {
    if (!rawStats) {
      return fallback;
    }

    try {
      const parsed = JSON.parse(rawStats) as { avg5min?: unknown };
      if (typeof parsed.avg5min === 'number' && Number.isFinite(parsed.avg5min)) {
        return parsed.avg5min;
      }
    } catch {
      return fallback;
    }

    return fallback;
  }

  private getLoopIntervalMs(): number {
    return this.getPositiveNumberConfig('latency.loopIntervalMs', 2000);
  }

  private getMinDivergencePct(): number {
    return this.getPositiveNumberConfig('latency.minDivergencePct', 0.1);
  }

  private getMinViableMs(): number {
    return this.getPositiveNumberConfig('latency.minViableMs', 800);
  }

  private getMinViableMsForCurrentMode(): number {
    const isDryRun = this.configService.get<boolean>('executor.dryRun') === true;
    if (!isDryRun) {
      return this.getMinViableMs();
    }

    return this.getPositiveNumberConfig('latency.minViableMsDryRun', 150);
  }

  private getViableHoldMs(): number {
    const isDryRun = this.configService.get<boolean>('executor.dryRun') === true;
    if (!isDryRun) {
      return 0;
    }

    const value = this.configService.get<number>('latency.viableHoldMsDryRun');
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      return Math.round(value);
    }

    return 8000;
  }

  private getExecutionTimeMs(): number {
    return this.getPositiveNumberConfig('latency.executionTimeMs', 200);
  }

  private getHistorySize(): number {
    const value = this.getPositiveNumberConfig('latency.historySize', 100);
    return Math.max(10, Math.round(value));
  }

  private getRequiredLagMs(): number {
    return Math.max(this.getMinViableMsForCurrentMode(), this.getExecutionTimeMs() + 150);
  }

  private getPositiveNumberConfig(key: string, fallback: number): number {
    const value = this.configService.get<number>(key);
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value;
    }

    return fallback;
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

  private async tryGetMidpoint(tokenId: string, marketSlug: string): Promise<number> {
    try {
      return await this.clobService.getMidpoint(tokenId);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (this.isRecoverableMidpointError(message)) {
        this.logRecoverableMidpointError(message, tokenId, marketSlug);
        return Number.NaN;
      }

      throw error;
    }
  }

  private isRecoverableMidpointError(message: string): boolean {
    const normalized = message.toLowerCase();
    return (
      normalized.includes('no orderbook exists for the requested token id') ||
      normalized.includes('resposta de midpoint sem campo mid')
    );
  }

  private logRecoverableMidpointError(message: string, tokenId: string, marketSlug: string): void {
    const nowMs = Date.now();
    if (nowMs - this.lastRecoverableLogAtMs < 60_000) {
      return;
    }

    this.lastRecoverableLogAtMs = nowMs;
    this.logger.debug(
      `Midpoint indisponivel para mercado ${marketSlug} (token ${tokenId.slice(0, 8)}...): ${message}`,
    );
  }

  private tryGetMidpointFromActiveWsSubscription(marketSlug: string): number {
    const status = this.polyStreamService.getStatus();
    const assets = status.subscribedAssets;

    if (assets.length === 0) {
      return Number.NaN;
    }

    for (const assetId of assets) {
      const priceChange = this.polymarketWsService.getPriceChangeSnapshot(assetId);
      if (priceChange) {
        const bestBid = this.parseNumber(priceChange.bestBid, Number.NaN);
        const bestAsk = this.parseNumber(priceChange.bestAsk, Number.NaN);

        if (Number.isFinite(bestBid) && Number.isFinite(bestAsk) && bestBid > 0 && bestAsk > 0) {
          const midpoint = (bestBid + bestAsk) / 2;
          if (Number.isFinite(midpoint) && midpoint > 0) {
            return midpoint;
          }
        }

        const tradedPrice = this.parseNumber(priceChange.price, Number.NaN);
        if (Number.isFinite(tradedPrice) && tradedPrice > 0) {
          return tradedPrice;
        }
      }

      const bestBidAsk = this.polymarketWsService.getBestBidAskSnapshot(assetId);
      if (bestBidAsk) {
        const bestBid = this.parseNumber(bestBidAsk.bestBid, Number.NaN);
        const bestAsk = this.parseNumber(bestBidAsk.bestAsk, Number.NaN);
        if (Number.isFinite(bestBid) && Number.isFinite(bestAsk) && bestBid > 0 && bestAsk > 0) {
          const midpoint = (bestBid + bestAsk) / 2;
          if (Number.isFinite(midpoint) && midpoint > 0) {
            return midpoint;
          }
        }
      }

      const lastTrade = this.polymarketWsService.getLastTradeSnapshot(assetId);
      if (lastTrade) {
        const lastTradePrice = this.parseNumber(lastTrade.lastTradePrice, Number.NaN);
        if (Number.isFinite(lastTradePrice) && lastTradePrice > 0) {
          return lastTradePrice;
        }
      }
    }

    this.logger.debug(
      `Midpoint indisponivel via WS para mercado ${marketSlug}. Nenhum snapshot valido nos assets ativos.`,
    );
    return Number.NaN;
  }
}


