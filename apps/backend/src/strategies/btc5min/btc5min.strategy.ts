import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { ClobService } from '../../polymarket/clob.service';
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

  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
    private readonly redisService: RedisService,
    private readonly clobService: ClobService,
    private readonly analyzer: Btc5minAnalyzer,
  ) {
    super('Btc5minStrategy', 15_000, new Logger(Btc5minStrategy.name));
  }

  async findActiveBtc5minMarkets(): Promise<ActiveBtc5minMarket[]> {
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

  protected async executeCycle(): Promise<void> {
    if (!this.isStrategyRunning()) {
      return;
    }

    const markets = await this.findActiveBtc5minMarkets();
    if (markets.length === 0) {
      return;
    }

    const accounts = await this.findEligibleAccounts();
    if (accounts.length === 0) {
      this.logger.warn('Nenhuma conta ativa elegível para executar btc5min.strategy.');
      return;
    }

    for (const accountId of accounts) {
      for (const market of markets) {
        const analysis = await this.analyzer.analyze(market.marketId);
        await this.logAnalysis(accountId, market.marketId, analysis);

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

        await this.publishSignal(signal);
      }
    }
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

  private async publishSignal(signal: TradingSignalPayload): Promise<void> {
    const channel = `signals:${signal.accountId}`;
    await this.redisService.publish(channel, JSON.stringify(signal));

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
        },
      },
    });
  }

  private async logAnalysis(
    accountId: string,
    marketId: string,
    analysis: AnalyzeResult,
  ): Promise<void> {
    const analysisSummary = {
      direction: analysis.direction,
      confidence: analysis.confidence,
      lagArbitrageDirection: analysis.signals.lagArbitrage.direction,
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
          analysisSummary,
        },
      },
    });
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
    const hasFiveMinute = value.includes('5min') || value.includes('5-min') || value.includes('5 min');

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

