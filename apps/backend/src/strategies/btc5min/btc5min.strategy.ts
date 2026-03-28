import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { ClobService } from '../../polymarket/clob.service';
import { PolyStreamService } from '../../polymarket/poly-stream.service';
import { RedisService } from '../../redis/redis.service';
import { BaseStrategy } from '../base.strategy';
import { AnalyzeResult, Btc5minAnalyzer } from './btc5min.analyzer';

type StrategyDirection = 'UP' | 'DOWN';

interface ActiveBtc5minMarket {
  marketId: string;
  yesTokenId: string;
  noTokenId: string;
  endsAt: string;
}

interface TradingSignalPayload {
  id: string;
  strategyId: 'btc5min';
  accountId: string;
  marketId: string;
  tokenId: string;
  direction: 'BUY_YES' | 'BUY_NO';
  confidence: number;
  suggestedSize: number;
  suggestedPrice: number;
  orderType: 'FOK';
  metadata: Record<string, unknown>;
  expiresAt: number;
  createdAt: number;
}

interface RedisCycleSnapshot {
  [key: string]: number | boolean | null;
  btcPriceLive: number | null;
  lagViable: boolean;
  lagCurrentMs: number | null;
  oracleUpdateProbability: number | null;
}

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
}

@Injectable()
export class Btc5minStrategy extends BaseStrategy {
  private readonly strategyId = 'btc5min';
  private lastCycleAtMs: number | null = null;
  private lastAnalysisAtMs: number | null = null;
  private lastSignalAtMs: number | null = null;
  private lastCycleReason: string = 'Aguardando primeiro ciclo';
  private lastNoMarketWarnAtMs = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
    private readonly redisService: RedisService,
    private readonly clobService: ClobService,
    private readonly polyStreamService: PolyStreamService,
    private readonly analyzer: Btc5minAnalyzer,
  ) {
    super(
      'Btc5minStrategy',
      Btc5minStrategy.resolveCycleIntervalMs(configService),
      new Logger(Btc5minStrategy.name),
    );
  }

  private static resolveCycleIntervalMs(configService: ConfigService): number {
    const isDryRun = configService.get<boolean>('executor.dryRun') === true;
    const key = isDryRun ? 'btc5min.cycleIntervalMsDryRun' : 'btc5min.cycleIntervalMs';
    const fallback = isDryRun ? 5_000 : 15_000;
    const configured = configService.get<number>(key);

    if (typeof configured === 'number' && Number.isFinite(configured) && configured >= 1_000) {
      return Math.round(configured);
    }

    return fallback;
  }

  async findActiveBtc5minMarkets(): Promise<ActiveBtc5minMarket[]> {
    const fromPolyStream = this.findMarketFromPolyStreamStatus();
    if (fromPolyStream) {
      return [fromPolyStream];
    }

    const gammaApi =
      this.configService.get<string>('polymarket.gammaApi') ?? 'https://gamma-api.polymarket.com';
    const endpoint = `${gammaApi.replace(/\/$/, '')}/events?active=true&closed=false`;

    try {
      const response = await fetch(endpoint);
      if (!response.ok) {
        this.logger.warn(`Gamma API retornou status ${response.status} ao buscar eventos ativos.`);
        return [];
      }

      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload)) {
        return [];
      }

      const markets: ActiveBtc5minMarket[] = [];

      for (const eventEntry of payload) {
        const parsedEvent = this.parseGammaEvent(eventEntry);
        if (!parsedEvent) {
          continue;
        }

        const eventSlug = this.normalizeText(parsedEvent.slug ?? '');
        const eventLooksLikeBtc5min = this.isBtc5minText(eventSlug);

        for (const market of parsedEvent.markets ?? []) {
          const marketId = typeof market.id === 'string' ? market.id : '';
          if (!marketId) {
            continue;
          }

          const marketText = this.normalizeText(
            `${market.slug ?? ''} ${market.question ?? ''} ${eventSlug}`,
          );

          if (!eventLooksLikeBtc5min && !this.isBtc5minText(marketText)) {
            continue;
          }

          const tokenIds = this.parseStringArray(market.clobTokenIds);
          if (tokenIds.length < 2) {
            continue;
          }

          const outcomes = this.parseStringArray(market.outcomes);
          const yesIndex = outcomes.findIndex((value) => value.toLowerCase() === 'yes');
          const noIndex = outcomes.findIndex((value) => value.toLowerCase() === 'no');

          const yesTokenId = yesIndex >= 0 ? tokenIds[yesIndex] : tokenIds[0];
          const noTokenId = noIndex >= 0 ? tokenIds[noIndex] : tokenIds[1];
          const endsAt = typeof market.endDate === 'string' ? market.endDate : '';

          if (!yesTokenId || !noTokenId || !endsAt) {
            continue;
          }

          markets.push({
            marketId,
            yesTokenId,
            noTokenId,
            endsAt,
          });
        }
      }

      return markets;
    } catch (error) {
      this.logger.error(
        `Falha ao buscar mercados ativos BTC 5min: ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  private findMarketFromPolyStreamStatus(): ActiveBtc5minMarket | null {
    const status = this.polyStreamService.getStatus();

    if (!status.running || !status.currentMarketId) {
      return null;
    }

    if (!status.currentMarketSlug || !this.isBtc5minText(this.normalizeText(status.currentMarketSlug))) {
      return null;
    }

    if (!status.currentMarketEndAt) {
      return null;
    }

    if (status.subscribedAssets.length < 2) {
      return null;
    }

    const [yesTokenId, noTokenId] = status.subscribedAssets;
    if (!yesTokenId || !noTokenId) {
      return null;
    }

    return {
      marketId: status.currentMarketId,
      yesTokenId,
      noTokenId,
      endsAt: status.currentMarketEndAt,
    };
  }

  protected async executeCycle(): Promise<void> {
    if (!this.isStrategyRunning()) {
      return;
    }

    const cycleId = this.createCycleId();
    const cycleStartedAtMs = Date.now();
    const redisSnapshot = await this.captureRedisCycleSnapshot();

    this.logger.log(
      `[cycle_start] cycleId=${cycleId} strategy=${this.strategyId} ` +
        `btcPrice=${this.formatNullableNumber(redisSnapshot.btcPriceLive)} ` +
        `lagViable=${redisSnapshot.lagViable} ` +
        `lagCurrentMs=${this.formatNullableNumber(redisSnapshot.lagCurrentMs)} ` +
        `oracleProb=${this.formatNullableNumber(redisSnapshot.oracleUpdateProbability)}`,
    );

    this.lastCycleAtMs = Date.now();
    this.lastCycleReason = 'Ciclo iniciado';

    const markets = await this.findActiveBtc5minMarkets();
    if (markets.length === 0) {
      this.lastCycleReason = 'Sem mercado elegível BTC 5m para análise';

      // Evita ficar "morto silencioso" no diagnóstico do operador.
      if (Date.now() - this.lastNoMarketWarnAtMs > 60_000) {
        this.lastNoMarketWarnAtMs = Date.now();
        this.logger.warn(
          `[cycle_no_market] cycleId=${cycleId} [CEREBRO] Sem mercado elegível BTC 5m neste ciclo.`,
        );
      }

      this.logger.log(
        `[cycle_end] cycleId=${cycleId} analyses=0 signals=0 reason=no_market durationMs=${Date.now() - cycleStartedAtMs}`,
      );

      return;
    }

    const accounts = await this.findEligibleAccounts();
    if (accounts.length === 0) {
      this.logger.warn('Nenhuma conta ativa elegível para executar btc5min.strategy.');
      this.lastCycleReason = 'Sem conta elegível';
      this.logger.log(
        `[cycle_end] cycleId=${cycleId} analyses=0 signals=0 reason=no_account durationMs=${Date.now() - cycleStartedAtMs}`,
      );
      return;
    }

    let analysesCount = 0;
    let publishedCount = 0;

    for (const accountId of accounts) {
      for (const market of markets) {
        const analysisStartedAtMs = Date.now();
        const analysis = await this.analyzer.analyze({
          marketId: market.marketId,
          yesTokenId: market.yesTokenId,
          noTokenId: market.noTokenId,
          endsAt: market.endsAt,
        });
        const analysisDurationMs = Date.now() - analysisStartedAtMs;
        analysesCount += 1;

        this.logger.log(
          `[analysis_done] cycleId=${cycleId} accountId=${accountId} marketId=${market.marketId} ` +
            `direction=${analysis.direction} confidence=${analysis.confidence.toFixed(3)} ` +
            `durationMs=${analysisDurationMs} lagViable=${redisSnapshot.lagViable} ` +
            `btcPrice=${this.formatNullableNumber(redisSnapshot.btcPriceLive)} ` +
            `s1Direction=${analysis.signals.lagArbitrage.direction} ` +
            `s1Reason="${this.toInlineReason(analysis.signals.lagArbitrage.reason)}"`,
        );

        this.lastAnalysisAtMs = Date.now();
        await this.logAnalysis(accountId, market.marketId, analysis, cycleId, redisSnapshot);

        const minConfidence = this.getMinConfidence();
        if (!this.shouldCreateSignal(analysis, minConfidence)) {
          continue;
        }

        const hasOpenPosition = await this.hasOpenPosition(accountId, market.marketId);
        if (hasOpenPosition) {
          await this.prismaService.botLog.create({
            data: {
              accountId,
              level: 'INFO',
              message: `Sinal ignorado por posição aberta no mercado ${market.marketId}.`,
              metadata: {
                strategyId: this.strategyId,
                marketId: market.marketId,
              },
            },
          });
          continue;
        }

        const signal = await this.buildSignal(accountId, market, analysis);
        if (!signal) {
          continue;
        }

        await this.publishSignal(signal, cycleId);
        publishedCount += 1;
        this.lastSignalAtMs = Date.now();
        this.lastCycleReason = `Sinal publicado para market ${market.marketId}`;
      }
    }

    this.logger.log(
      `[cycle_end] cycleId=${cycleId} analyses=${analysesCount} signals=${publishedCount} durationMs=${Date.now() - cycleStartedAtMs}`,
    );

    if (!this.lastSignalAtMs || Date.now() - this.lastSignalAtMs > 60_000) {
      this.lastCycleReason = 'Analisando mercado sem publicar sinal neste momento';
    }
  }

  getAnalyzerStatus(): {
    isAlive: boolean;
    lastCycleAt: string | null;
    lastAnalysisAt: string | null;
    lastSignalAt: string | null;
    reason: string;
  } {
    const now = Date.now();
    const isAlive = this.lastCycleAtMs !== null && now - this.lastCycleAtMs <= 45_000;

    return {
      isAlive,
      lastCycleAt: this.lastCycleAtMs ? new Date(this.lastCycleAtMs).toISOString() : null,
      lastAnalysisAt: this.lastAnalysisAtMs ? new Date(this.lastAnalysisAtMs).toISOString() : null,
      lastSignalAt: this.lastSignalAtMs ? new Date(this.lastSignalAtMs).toISOString() : null,
      reason: this.lastCycleReason,
    };
  }

  private async findEligibleAccounts(): Promise<string[]> {
    const activeAccounts = await this.prismaService.account.findMany({
      where: { isActive: true },
      include: {
        strategies: true,
      },
    });

    const enabledAccounts = activeAccounts
      .filter((account) =>
        account.strategies.some(
          (strategy) => strategy.strategyId === this.strategyId && strategy.isEnabled,
        ),
      )
      .map((account) => account.id);

    // Enquanto a UI de estratégias ainda não está pronta, fallback para contas ativas.
    if (enabledAccounts.length === 0) {
      return activeAccounts.map((account) => account.id);
    }

    return enabledAccounts;
  }

  private getMinConfidence(): number {
    const value = this.configService.get<number>('risk.btc5minMinConfidence');
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value;
    }

    return 0.65;
  }

  private shouldCreateSignal(analysis: AnalyzeResult, minConfidence: number): boolean {
    if (analysis.direction === 'SKIP') {
      return false;
    }

    return analysis.confidence >= minConfidence;
  }

  private async hasOpenPosition(accountId: string, marketId: string): Promise<boolean> {
    const position = await this.prismaService.position.findFirst({
      where: {
        accountId,
        marketId,
        status: 'OPEN',
      },
      select: { id: true },
    });

    return Boolean(position);
  }

  private async buildSignal(
    accountId: string,
    market: ActiveBtc5minMarket,
    analysis: AnalyzeResult,
  ): Promise<TradingSignalPayload | null> {
    if (analysis.direction !== 'UP' && analysis.direction !== 'DOWN') {
      return null;
    }

    const direction = analysis.direction as StrategyDirection;
    const tokenId = direction === 'UP' ? market.yesTokenId : market.noTokenId;
    const signalDirection = direction === 'UP' ? 'BUY_YES' : 'BUY_NO';

    const midpoint = await this.safeGetMidpoint(tokenId);
    const suggestedPrice = Number.isFinite(midpoint)
      ? this.clamp(midpoint, 0.01, 0.99)
      : direction === 'UP'
        ? 0.55
        : 0.45;

    const maxPosition = this.configService.get<number>('risk.maxPositionUsdc');
    const suggestedSize =
      typeof maxPosition === 'number' && Number.isFinite(maxPosition) && maxPosition > 0
        ? maxPosition
        : 50;

    const now = Date.now();

    return {
      id: randomUUID(),
      strategyId: 'btc5min',
      accountId,
      marketId: market.marketId,
      tokenId,
      direction: signalDirection,
      confidence: analysis.confidence,
      suggestedSize,
      suggestedPrice,
      orderType: 'FOK',
      metadata: {
        analysis,
        market,
      },
      expiresAt: now + 20_000,
      createdAt: now,
    };
  }

  private async publishSignal(signal: TradingSignalPayload, cycleId: string): Promise<void> {
    const channel = `signals:${signal.accountId}`;
    await this.redisService.publish(channel, JSON.stringify(signal));

    this.logger.log(
      `[signal_published] cycleId=${cycleId} accountId=${signal.accountId} signalId=${signal.id} ` +
        `marketId=${signal.marketId} direction=${signal.direction} confidence=${signal.confidence.toFixed(3)}`,
    );

    await this.prismaService.botLog.create({
      data: {
        accountId: signal.accountId,
        level: 'INFO',
        message: `Sinal publicado (${signal.direction}) para market ${signal.marketId}.`,
        metadata: {
          strategyId: signal.strategyId,
          confidence: signal.confidence,
          suggestedSize: signal.suggestedSize,
          suggestedPrice: signal.suggestedPrice,
          signalId: signal.id,
          cycleId,
        },
      },
    });
  }

  private async logAnalysis(
    accountId: string,
    marketId: string,
    analysis: AnalyzeResult,
    cycleId: string,
    redisSnapshot: RedisCycleSnapshot,
  ): Promise<void> {
    const analysisSummary = {
      direction: analysis.direction,
      confidence: analysis.confidence,
      lagArbitrageDirection: analysis.signals.lagArbitrage.direction,
      lagArbitrageReason: analysis.signals.lagArbitrage.reason,
      lagArbitrageMetaReason:
        typeof analysis.signals.lagArbitrage.metadata?.reason === 'string'
          ? analysis.signals.lagArbitrage.metadata.reason
          : null,
      momentumDirection: analysis.signals.momentumTecnico.direction,
      orderbookDirection: analysis.signals.orderbookImbalance.direction,
      tempoRestanteReason: analysis.signals.tempoRestante.reason,
    };

    await this.prismaService.botLog.create({
      data: {
        accountId,
        level: 'INFO',
        message: `Análise btc5min concluída para market ${marketId}: ${analysis.direction} (${analysis.confidence.toFixed(3)}).`,
        metadata: {
          strategyId: this.strategyId,
          marketId,
          cycleId,
          redisSnapshot,
          analysisSummary,
        },
      },
    });
  }

  private async captureRedisCycleSnapshot(): Promise<RedisCycleSnapshot> {
    const [livePriceRaw, lagViableRaw, lagCurrentRaw, oracleProbabilityRaw] = await Promise.all([
      this.redisService.get('btc:price:live'),
      this.redisService.get('lag:viable'),
      this.redisService.get('lag:current'),
      this.redisService.get('oracle:update_probability'),
    ]);

    return {
      btcPriceLive: this.extractNumberFromRedisValue(livePriceRaw),
      lagViable: lagViableRaw === 'true',
      lagCurrentMs: this.extractNumberFromRedisValue(lagCurrentRaw),
      oracleUpdateProbability: this.extractNumberFromRedisValue(oracleProbabilityRaw),
    };
  }

  private createCycleId(): string {
    return `btc5m-${Date.now()}-${randomUUID().slice(0, 8)}`;
  }

  private extractNumberFromRedisValue(value: string | null): number | null {
    if (!value) {
      return null;
    }

    const direct = Number(value);
    if (Number.isFinite(direct)) {
      return direct;
    }

    try {
      const parsed = JSON.parse(value) as unknown;
      if (typeof parsed === 'number' && Number.isFinite(parsed)) {
        return parsed;
      }

      if (parsed && typeof parsed === 'object') {
        const numericCandidate = (parsed as Record<string, unknown>).current;
        if (typeof numericCandidate === 'number' && Number.isFinite(numericCandidate)) {
          return numericCandidate;
        }

        const probabilityCandidate = (parsed as Record<string, unknown>).probability;
        if (typeof probabilityCandidate === 'number' && Number.isFinite(probabilityCandidate)) {
          return probabilityCandidate;
        }
      }
    } catch {
      return null;
    }

    return null;
  }

  private formatNullableNumber(value: number | null): string {
    if (value === null || !Number.isFinite(value)) {
      return 'n/a';
    }

    return value.toFixed(3);
  }

  private toInlineReason(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
  }

  private async safeGetMidpoint(tokenId: string): Promise<number> {
    try {
      return await this.clobService.getMidpoint(tokenId);
    } catch {
      return Number.NaN;
    }
  }

  private parseGammaEvent(value: unknown): GammaEventLike | null {
    if (!value || typeof value !== 'object') {
      return null;
    }

    return value as GammaEventLike;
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

  private normalizeText(value: string): string {
    return value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  private isBtc5minText(value: string): boolean {
    const hasBitcoin = value.includes('bitcoin') || value.includes('btc');
    const hasFiveMinute =
      value.includes('5m') ||
      value.includes('5min') ||
      value.includes('5-min') ||
      value.includes('5 min');

    return hasBitcoin && hasFiveMinute;
  }

  private clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) {
      return min;
    }

    if (value < min) {
      return min;
    }

    if (value > max) {
      return max;
    }

    return value;
  }
}

