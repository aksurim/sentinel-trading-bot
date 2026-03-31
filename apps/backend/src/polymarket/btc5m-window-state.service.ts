import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { BinanceWsService, BtcPriceUpdateEvent } from './binance-ws.service';
import { PolyStreamService } from './poly-stream.service';
import {
  BtcChainlinkTick,
  PolymarketPriceWsService,
} from './polymarket-price-ws.service';

export type Btc5mBlockedReason = 'AGUARDANDO_NOVA_JANELA' | 'AGUARDANDO_CAPTURA_BEAT' | null;

export interface Btc5mWindowLiveSnapshot {
  marketId: string;
  slug: string;
  startDate: string;
  endDate: string;
  marketStartTs: number;
  marketEndTs: number;

  currentPricePolymarket: number | null;
  priceToBeatPolymarket: number | null;
  deltaPolymarket: number | null;
  capturedAtPolymarket: number | null;

  currentPriceBinance: number | null;
  priceToBeatBinance: number | null;
  deltaBinance: number | null;
  capturedAtBinance: number | null;

  isWindowReady: boolean;
  blockedReason: Btc5mBlockedReason;

  sources: {
    polymarket: 'chainlink';
    binance: 'trade' | null;
  };

  version: 'v1';
  updatedAt: number;
}

const LIVE_KEY = 'btc5m:window:live';
const MARKET_KEY_PREFIX = 'btc5m:window:market';
const MARKET_TTL_SECONDS = 2 * 60 * 60;

@Injectable()
export class Btc5mWindowStateService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(Btc5mWindowStateService.name);
  private static readonly BINANCE_BEAT_FALLBACK_WAIT_MS = 8_000;
  private syncTimer: NodeJS.Timeout | null = null;
  private unsubscribePolyTick: (() => void) | null = null;
  private unsubscribeBinanceTick: (() => void) | null = null;
  private snapshot: Btc5mWindowLiveSnapshot | null = null;
  private firstMarketSeen = false;
  private latestBinanceTick: BtcPriceUpdateEvent | null = null;

  constructor(
    private readonly redisService: RedisService,
    private readonly polyStreamService: PolyStreamService,
    private readonly polymarketPriceWsService: PolymarketPriceWsService,
    private readonly binanceWsService: BinanceWsService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.unsubscribePolyTick = this.polymarketPriceWsService.onPriceTick((tick) => {
      void this.onChainlinkTick(tick);
    });

    this.unsubscribeBinanceTick = this.binanceWsService.onPriceUpdate((event) => {
      void this.onBinanceTick(event);
    });

    await this.syncMarketFromPolyStream();

    this.syncTimer = setInterval(() => {
      void this.syncMarketFromPolyStream();
    }, 1_000);
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.unsubscribePolyTick) {
      this.unsubscribePolyTick();
      this.unsubscribePolyTick = null;
    }

    if (this.unsubscribeBinanceTick) {
      this.unsubscribeBinanceTick();
      this.unsubscribeBinanceTick = null;
    }

    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }

  getSnapshot(): Btc5mWindowLiveSnapshot | null {
    return this.snapshot;
  }

  private async syncMarketFromPolyStream(): Promise<void> {
    const status = this.polyStreamService.getStatus();
    const marketId = status.currentMarketId;
    const slug = status.currentMarketSlug;
    const startDate = status.currentMarketStartAt;
    const endDate = status.currentMarketEndAt;

    if (!marketId || !slug || !startDate || !endDate) {
      this.snapshot = null;
      await this.redisService.del(LIVE_KEY);
      return;
    }

    const startTs = Date.parse(startDate);
    const endTs = Date.parse(endDate);
    if (!Number.isFinite(startTs) || !Number.isFinite(endTs)) {
      return;
    }

    const isChangedMarket = !this.snapshot || this.snapshot.marketId !== marketId;
    if (!isChangedMarket) {
      return;
    }

    const now = Date.now();
    const startedInMiddle = !this.firstMarketSeen && now - startTs > 2_000;

    this.snapshot = {
      marketId,
      slug,
      startDate,
      endDate,
      marketStartTs: startTs,
      marketEndTs: endTs,
      currentPricePolymarket: null,
      priceToBeatPolymarket: null,
      deltaPolymarket: null,
      capturedAtPolymarket: null,
      currentPriceBinance: null,
      priceToBeatBinance: null,
      deltaBinance: null,
      capturedAtBinance: null,
      isWindowReady: false,
      blockedReason: startedInMiddle ? 'AGUARDANDO_NOVA_JANELA' : 'AGUARDANDO_CAPTURA_BEAT',
      sources: {
        polymarket: 'chainlink',
        binance: this.latestBinanceTick ? 'trade' : null,
      },
      version: 'v1',
      updatedAt: now,
    };

    this.firstMarketSeen = true;

    this.logger.log(
      `[BTC5M-WINDOW] Mercado sincronizado: ${marketId} (${slug}) bloqueio=${this.snapshot.blockedReason ?? 'nenhum'}`,
    );

    await this.persistSnapshot(this.snapshot);
  }

  private async onChainlinkTick(tick: BtcChainlinkTick): Promise<void> {
    if (!this.snapshot) {
      return;
    }

    const updated: Btc5mWindowLiveSnapshot = {
      ...this.snapshot,
      currentPricePolymarket: tick.value,
      updatedAt: Date.now(),
    };

    if (
      updated.blockedReason !== 'AGUARDANDO_NOVA_JANELA' &&
      updated.priceToBeatPolymarket === null &&
      tick.timestamp >= updated.marketStartTs
    ) {
      updated.priceToBeatPolymarket = tick.value;
      updated.capturedAtPolymarket = tick.timestamp;
      this.logger.log(
        `[BTC5M-WINDOW] Beat Polymarket capturado: marketId=${updated.marketId} value=${tick.value.toFixed(2)} source=${tick.source}`,
      );

      this.captureBinanceBeatIfEligible(updated, 'capture-polymarket');
    }

    this.captureBinanceBeatIfEligible(updated, 'periodic-check');

    if (updated.priceToBeatPolymarket !== null && updated.currentPricePolymarket !== null) {
      updated.deltaPolymarket = updated.currentPricePolymarket - updated.priceToBeatPolymarket;
    }

    if (updated.priceToBeatBinance !== null && updated.currentPriceBinance !== null) {
      updated.deltaBinance = updated.currentPriceBinance - updated.priceToBeatBinance;
    }

    updated.isWindowReady =
      updated.blockedReason !== 'AGUARDANDO_NOVA_JANELA' &&
      updated.priceToBeatPolymarket !== null &&
      updated.priceToBeatBinance !== null;

    if (
      updated.blockedReason === 'AGUARDANDO_CAPTURA_BEAT' &&
      updated.priceToBeatPolymarket !== null &&
      updated.priceToBeatBinance !== null
    ) {
      updated.blockedReason = null;
    }

    this.snapshot = updated;
    await this.persistSnapshot(updated);
  }

  private async onBinanceTick(event: BtcPriceUpdateEvent): Promise<void> {
    this.latestBinanceTick = event;

    if (!this.snapshot) {
      return;
    }

    const updated: Btc5mWindowLiveSnapshot = {
      ...this.snapshot,
      currentPriceBinance: event.price,
      sources: {
        ...this.snapshot.sources,
        binance: 'trade',
      },
      updatedAt: Date.now(),
    };

    this.captureBinanceBeatIfEligible(updated, 'binance-tick');

    if (updated.priceToBeatBinance !== null && updated.currentPriceBinance !== null) {
      updated.deltaBinance = updated.currentPriceBinance - updated.priceToBeatBinance;
    }

    if (
      updated.blockedReason === 'AGUARDANDO_CAPTURA_BEAT' &&
      updated.priceToBeatPolymarket !== null &&
      updated.priceToBeatBinance !== null
    ) {
      updated.blockedReason = null;
    }

    updated.isWindowReady =
      updated.blockedReason !== 'AGUARDANDO_NOVA_JANELA' &&
      updated.priceToBeatPolymarket !== null &&
      updated.priceToBeatBinance !== null;

    this.snapshot = updated;
    await this.persistSnapshot(updated);
  }

  private captureBinanceBeatIfEligible(
    snapshot: Btc5mWindowLiveSnapshot,
    reason: 'capture-polymarket' | 'periodic-check' | 'binance-tick',
  ): void {
    if (snapshot.blockedReason === 'AGUARDANDO_NOVA_JANELA') {
      return;
    }

    if (snapshot.priceToBeatPolymarket === null || snapshot.capturedAtPolymarket === null) {
      return;
    }

    if (snapshot.priceToBeatBinance !== null) {
      return;
    }

    const tick = this.latestBinanceTick;
    const polyCapturedAt = snapshot.capturedAtPolymarket;

    if (tick && tick.tradeTime >= polyCapturedAt) {
      snapshot.priceToBeatBinance = tick.price;
      snapshot.capturedAtBinance = tick.tradeTime;
      snapshot.sources.binance = 'trade';
      this.logger.log(
        `[BTC5M-WINDOW] Beat Binance capturado: marketId=${snapshot.marketId} value=${tick.price.toFixed(2)} capturedAt=${tick.tradeTime} reason=${reason}`,
      );
      return;
    }

    const fallbackAgeMs = Date.now() - polyCapturedAt;
    if (tick && fallbackAgeMs >= Btc5mWindowStateService.BINANCE_BEAT_FALLBACK_WAIT_MS) {
      snapshot.priceToBeatBinance = tick.price;
      snapshot.capturedAtBinance = tick.tradeTime;
      snapshot.sources.binance = 'trade';
      this.logger.warn(
        `[BTC5M-WINDOW] Beat Binance capturado por fallback de atraso: marketId=${snapshot.marketId} value=${tick.price.toFixed(2)} capturedAt=${tick.tradeTime} atrasoMs=${fallbackAgeMs}`,
      );
      return;
    }

    if (!tick && reason !== 'periodic-check') {
      this.logger.warn(
        `[BTC5M-WINDOW] Sem tick Binance para capturar beat: marketId=${snapshot.marketId} reason=${reason}`,
      );
    }
  }

  private async persistSnapshot(snapshot: Btc5mWindowLiveSnapshot): Promise<void> {
    const serialized = JSON.stringify(snapshot);
    const marketKey = `${MARKET_KEY_PREFIX}:${snapshot.marketId}:${snapshot.marketStartTs}`;

    await this.redisService.set(LIVE_KEY, serialized);
    await this.redisService.set(marketKey, serialized, MARKET_TTL_SECONDS);
  }
}

