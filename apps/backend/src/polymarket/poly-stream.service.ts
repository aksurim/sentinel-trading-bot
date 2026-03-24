import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PolymarketWsService } from './websocket.service';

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

interface ActiveBtc5MinMarket {
  marketId: string;
  marketSlug: string;
  endsAtMs: number;
  yesTokenId: string;
  noTokenId: string;
  source: 'PRIMARY' | 'FALLBACK';
}

interface MarketCandidate {
  market: ActiveBtc5MinMarket;
  sortPriority: number;
}

export interface PolyStreamStatus {
  running: boolean;
  currentMarketId: string | null;
  currentMarketSlug: string | null;
  currentSource: 'PRIMARY' | 'FALLBACK' | null;
  preResyncAt: string | null;
  subscribedAssets: string[];
}

@Injectable()
export class PolyStreamService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PolyStreamService.name);

  private static readonly PRIMARY_SLUG_REGEX = /^btc-updown-5m-\d+$/;
  private static readonly FALLBACK_SLUG_REGEX = /^bitcoin-5m-\d{4}-\d{2}-\d{2}(?:-\d{2}-\d{2})?$/;
  private static readonly PRE_RESYNC_WINDOW_MS = 30_000;
  private static readonly DISCOVERY_POLL_MS = 15_000;
  private static readonly MAX_ASSETS_PER_SOCKET = 10;
  private static readonly GAMMA_API_RATE_LIMIT_RETRY_MS = 60_000; // 1 minuto ao receber 429
  private static readonly GAMMA_API_MIN_INTERVAL_MS = 5_000; // Mínimo entre chamadas (5s)

  private isRunning = false;
  private discoveryTimer: NodeJS.Timeout | null = null;
  private preResyncTimer: NodeJS.Timeout | null = null;
  private preResyncAtMs: number | null = null;
  private currentMarket: ActiveBtc5MinMarket | null = null;
  private subscribedAssets: string[] = [];
  private lastGammaApiCallMs = 0; // Controlar rate limit local
  private gammaApiRateLimitUntilMs = 0; // Timestamp até quando deve parar de chamar Gamma API

  constructor(
    private readonly configService: ConfigService,
    private readonly polymarketWsService: PolymarketWsService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.stop();
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    await this.syncMarketLifecycle('bootstrap');

    this.discoveryTimer = setInterval(() => {
      void this.syncMarketLifecycle('interval');
    }, PolyStreamService.DISCOVERY_POLL_MS);
  }

  async stop(): Promise<void> {
    this.isRunning = false;

    if (this.discoveryTimer) {
      clearInterval(this.discoveryTimer);
      this.discoveryTimer = null;
    }

    this.clearPreResyncTimer();
    await this.polymarketWsService.stop();
  }

  getStatus(): PolyStreamStatus {
    return {
      running: this.isRunning,
      currentMarketId: this.currentMarket?.marketId ?? null,
      currentMarketSlug: this.currentMarket?.marketSlug ?? null,
      currentSource: this.currentMarket?.source ?? null,
      preResyncAt: this.preResyncAtMs ? new Date(this.preResyncAtMs).toISOString() : null,
      subscribedAssets: [...this.subscribedAssets],
    };
  }

  private async syncMarketLifecycle(trigger: 'bootstrap' | 'interval' | 'pre-expiry'): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    const market = await this.discoverActiveMarket();
    if (!market) {
      this.logger.warn('Nenhum mercado BTC 5m ativo encontrado para subscricao WS.');
      return;
    }

    const hasChanged = !this.currentMarket || this.currentMarket.marketId !== market.marketId;

    if (hasChanged) {
      await this.applyMarketSubscription(market);
      this.logger.log(
        `Mercado BTC 5m sincronizado (${trigger}): ${market.marketSlug} [${market.source}]`,
      );
    }

    this.currentMarket = market;
    this.schedulePreExpiryResync(market.endsAtMs);
  }

  private async applyMarketSubscription(market: ActiveBtc5MinMarket): Promise<void> {
    const assets = [market.yesTokenId, market.noTokenId].filter((assetId) => assetId.trim().length > 0);

    if (assets.length === 0) {
      throw new Error('Mercado descoberto sem tokenIds validos para subscricao WS.');
    }

    if (assets.length > PolyStreamService.MAX_ASSETS_PER_SOCKET) {
      throw new Error(
        `Limite excedido: maximo de ${PolyStreamService.MAX_ASSETS_PER_SOCKET} instrumentos por socket publico.`,
      );
    }

    await this.polymarketWsService.setSubscription(assets);
    await this.polymarketWsService.start();
    this.subscribedAssets = assets;
  }

  private schedulePreExpiryResync(endsAtMs: number): void {
    this.clearPreResyncTimer();

    const targetMs = endsAtMs - PolyStreamService.PRE_RESYNC_WINDOW_MS;
    const delayMs = Math.max(0, targetMs - Date.now());

    this.preResyncAtMs = targetMs;
    this.preResyncTimer = setTimeout(() => {
      this.preResyncTimer = null;
      void this.syncMarketLifecycle('pre-expiry');
    }, delayMs);
  }

  private clearPreResyncTimer(): void {
    if (this.preResyncTimer) {
      clearTimeout(this.preResyncTimer);
      this.preResyncTimer = null;
    }

    this.preResyncAtMs = null;
  }

  private async discoverActiveMarket(): Promise<ActiveBtc5MinMarket | null> {
    const legacySlugs = this.buildLegacySlugCandidates();
    for (const slug of legacySlugs) {
      const market = await this.checkSlug(slug, 'PRIMARY');
      if (market) {
        return market;
      }
    }

    const fallbackSlugs = this.buildFallbackSlugCandidates();
    for (const slug of fallbackSlugs) {
      const market = await this.checkSlug(slug, 'FALLBACK');
      if (market) {
        return market;
      }
    }

    // Verificar se estamos em rate limit da Gamma API
    const now = Date.now();
    if (now < this.gammaApiRateLimitUntilMs) {
      this.logger.debug(
        `Gamma API em rate limit até ${new Date(this.gammaApiRateLimitUntilMs).toISOString()}. Pulando descoberta.`,
      );
      return null;
    }

    return this.discoverFromActiveEvents();
  }

  private async discoverFromActiveEvents(): Promise<ActiveBtc5MinMarket | null> {
    const endpoint = `${this.getGammaEventsBaseUrl()}?active=true&closed=false`;
    
    // Respeitar intervalo mínimo entre chamadas
    const now = Date.now();
    const timeSinceLastCall = now - this.lastGammaApiCallMs;
    if (timeSinceLastCall < PolyStreamService.GAMMA_API_MIN_INTERVAL_MS) {
      const waitMs = PolyStreamService.GAMMA_API_MIN_INTERVAL_MS - timeSinceLastCall;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    this.lastGammaApiCallMs = Date.now();

    try {
      const response = await fetch(endpoint);

      // Detectar rate limit (429)
      if (response.status === 429) {
        this.gammaApiRateLimitUntilMs = Date.now() + PolyStreamService.GAMMA_API_RATE_LIMIT_RETRY_MS;
        this.logger.warn(
          `Gamma API retornou 429 (rate limit). Pausando descoberta até ${new Date(this.gammaApiRateLimitUntilMs).toISOString()}`,
        );
        return null;
      }

      if (!response.ok) {
        throw new Error(`Gamma API retornou status ${response.status} na descoberta de mercado.`);
      }

      const payload = (await response.json()) as unknown;
      const events = this.extractEventList(payload);
      if (events.length === 0) {
        return null;
      }

      const candidates: MarketCandidate[] = [];
      for (const event of events) {
        const eventCandidates = this.mapEventCandidates(event);
        candidates.push(...eventCandidates);
      }

      if (candidates.length === 0) {
        return null;
      }

      candidates.sort((left, right) => {
        if (left.sortPriority !== right.sortPriority) {
          return left.sortPriority - right.sortPriority;
        }

        return left.market.endsAtMs - right.market.endsAtMs;
      });

      return candidates[0].market;
    } catch (error) {
      this.logger.error(
        `Erro ao chamar Gamma API: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private async checkSlug(
    slug: string,
    sourceHint: ActiveBtc5MinMarket['source'],
  ): Promise<ActiveBtc5MinMarket | null> {
    const endpoint = `${this.getGammaEventsBaseUrl()}?slug=${encodeURIComponent(slug)}`;

    try {
      const response = await fetch(endpoint);
      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as unknown;
      const events = this.extractEventList(payload);
      if (events.length === 0) {
        return null;
      }

      const candidates: MarketCandidate[] = [];
      for (const event of events) {
        const eventCandidates = this.mapEventCandidates(event, sourceHint);
        candidates.push(...eventCandidates);
      }

      if (candidates.length === 0) {
        return null;
      }

      candidates.sort((left, right) => left.market.endsAtMs - right.market.endsAtMs);
      return candidates[0].market;
    } catch {
      return null;
    }
  }

  private buildLegacySlugCandidates(): string[] {
    const nowMs = Date.now();
    const intervalMs = 5 * 60_000;
    const currentBucketStartMs = Math.floor(nowMs / intervalMs) * intervalMs;
    const buckets = [
      currentBucketStartMs,
      currentBucketStartMs + intervalMs,
      currentBucketStartMs + intervalMs * 2,
    ];

    return buckets.map((bucketMs) => `btc-updown-5m-${Math.floor(bucketMs / 1000)}`);
  }

  private buildFallbackSlugCandidates(): string[] {
    const nowMs = Date.now();
    const intervalMs = 5 * 60_000;
    const nextBucketStartMs = Math.ceil(nowMs / intervalMs) * intervalMs;
    const buckets = [nextBucketStartMs, nextBucketStartMs + intervalMs];

    const slugs = new Set<string>();
    for (const bucketMs of buckets) {
      const utcDate = new Date(bucketMs);
      const year = utcDate.getUTCFullYear();
      const month = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
      const day = String(utcDate.getUTCDate()).padStart(2, '0');
      const hour = String(utcDate.getUTCHours()).padStart(2, '0');
      const minute = String(utcDate.getUTCMinutes()).padStart(2, '0');

      slugs.add(`bitcoin-5m-${year}-${month}-${day}`);
      slugs.add(`bitcoin-5m-${year}-${month}-${day}-${hour}-${minute}`);
    }

    return [...slugs];
  }

  private getGammaEventsBaseUrl(): string {
    const gammaApiBaseUrl =
      this.configService.get<string>('polymarket.gammaApi') ?? 'https://gamma-api.polymarket.com';
    return `${gammaApiBaseUrl.replace(/\/$/, '')}/events`;
  }

  private extractEventList(payload: unknown): GammaEventLike[] {
    if (Array.isArray(payload)) {
      return payload.map((item) => this.parseGammaEvent(item)).filter((item): item is GammaEventLike => Boolean(item));
    }

    if (payload && typeof payload === 'object') {
      const maybeData = (payload as Record<string, unknown>).data;
      if (Array.isArray(maybeData)) {
        return maybeData
          .map((item) => this.parseGammaEvent(item))
          .filter((item): item is GammaEventLike => Boolean(item));
      }
    }

    return [];
  }

  private mapEventCandidates(
    event: GammaEventLike,
    sourceHint?: ActiveBtc5MinMarket['source'],
  ): MarketCandidate[] {
    const candidates: MarketCandidate[] = [];

    for (const market of event.markets ?? []) {
      const candidate = this.mapMarketCandidate(market, sourceHint);
      if (candidate) {
        candidates.push(candidate);
      }
    }

    return candidates;
  }

  private mapMarketCandidate(
    market: GammaMarketLike,
    sourceHint?: ActiveBtc5MinMarket['source'],
  ): MarketCandidate | null {
    if (market.closed === true || market.active === false) {
      return null;
    }

    const marketId = typeof market.id === 'string' ? market.id.trim() : '';
    if (!marketId) {
      return null;
    }

    const marketSlug = typeof market.slug === 'string' ? market.slug.trim().toLowerCase() : '';
    if (!marketSlug) {
      return null;
    }

    const endsAtMs = typeof market.endDate === 'string' ? Date.parse(market.endDate) : Number.NaN;
    if (!Number.isFinite(endsAtMs) || endsAtMs <= Date.now()) {
      return null;
    }

    const tokenIds = this.parseStringArray(market.clobTokenIds);
    if (tokenIds.length < 2) {
      return null;
    }

    const outcomes = this.parseStringArray(market.outcomes);
    const yesIndex = outcomes.findIndex((value) => value.toLowerCase() === 'yes');
    const noIndex = outcomes.findIndex((value) => value.toLowerCase() === 'no');

    const yesTokenId = yesIndex >= 0 ? tokenIds[yesIndex] : tokenIds[0];
    const noTokenId = noIndex >= 0 ? tokenIds[noIndex] : tokenIds[1];

    if (!yesTokenId || !noTokenId) {
      return null;
    }

    const resolvedSource = sourceHint ?? this.resolveMarketSource(marketSlug);

    if (resolvedSource === 'PRIMARY') {
      return {
        market: {
          marketId,
          marketSlug,
          endsAtMs,
          yesTokenId,
          noTokenId,
          source: resolvedSource,
        },
        sortPriority: 0,
      };
    }

    if (resolvedSource === 'FALLBACK') {
      return {
        market: {
          marketId,
          marketSlug,
          endsAtMs,
          yesTokenId,
          noTokenId,
          source: resolvedSource,
        },
        sortPriority: 1,
      };
    }

    return null;
  }

  private parseGammaEvent(value: unknown): GammaEventLike | null {
    if (!value || typeof value !== 'object') {
      return null;
    }

    return value as GammaEventLike;
  }

  private resolveMarketSource(marketSlug: string): ActiveBtc5MinMarket['source'] | null {
    if (PolyStreamService.PRIMARY_SLUG_REGEX.test(marketSlug)) {
      return 'PRIMARY';
    }

    if (PolyStreamService.FALLBACK_SLUG_REGEX.test(marketSlug)) {
      return 'FALLBACK';
    }

    return null;
  }

  private parseStringArray(raw: unknown): string[] {
    if (Array.isArray(raw)) {
      return raw.filter((value): value is string => typeof value === 'string');
    }

    if (typeof raw !== 'string' || !raw.trim()) {
      return [];
    }

    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed.filter((value): value is string => typeof value === 'string');
    } catch {
      return [];
    }
  }
}

