import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { ClobService } from '../../polymarket/clob.service';
import { RedisService } from '../../redis/redis.service';
import { Btc5mBrainDecision } from './btc5min-brain.types';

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
  side: 'BUY_YES' | 'BUY_NO';
  direction: 'BUY_YES' | 'BUY_NO';
  strength: number;
  confidence: number;
  suggestedSize: number;
  suggestedPrice: number;
  orderType: 'FOK';
  metadata: Record<string, unknown>;
  expiresAt: number;
  createdAt: number;
}

@Injectable()
export class Btc5minBrainActionService {
  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
    private readonly redisService: RedisService,
    private readonly clobService: ClobService,
  ) {}

  async executeDecision(
    accountId: string,
    market: ActiveBtc5minMarket,
    decision: Btc5mBrainDecision,
  ): Promise<boolean> {
    if (decision.action === 'HOLD') {
      return false;
    }

    const hasOpenPosition = await this.hasOpenPosition(accountId, market.marketId);
    if (hasOpenPosition) {
      await this.prismaService.botLog.create({
        data: {
          accountId,
          level: 'INFO',
          message: `Brain v1 ignorou entrada por posicao aberta no mercado ${market.marketId}.`,
          metadata: {
            strategyId: 'btc5min',
            marketId: market.marketId,
            action: decision.action,
            reason: decision.reason,
          },
        },
      });
      return false;
    }

    const side = decision.action === 'ENTER_BUY_YES' ? 'BUY_YES' : 'BUY_NO';
    const tokenId = side === 'BUY_YES' ? market.yesTokenId : market.noTokenId;
    const suggestedPrice = await this.resolveSuggestedPrice(tokenId);
    const suggestedSize = this.resolveSuggestedSize();
    const now = Date.now();

    const signal: TradingSignalPayload = {
      id: randomUUID(),
      strategyId: 'btc5min',
      accountId,
      marketId: market.marketId,
      tokenId,
      side,
      direction: side,
      strength: decision.confidence,
      confidence: decision.confidence,
      suggestedSize,
      suggestedPrice,
      orderType: 'FOK',
      metadata: {
        mode: 'BRAIN_V1',
        reason: decision.reason,
        context: decision.context,
        decisionMetadata: decision.metadata,
      },
      expiresAt: now + 20_000,
      createdAt: now,
    };

    const channel = `signals:${accountId}`;
    await this.redisService.publish(channel, JSON.stringify(signal));

    await this.prismaService.botLog.create({
      data: {
        accountId,
        level: 'TRADE',
        message: `Brain v1 publicou sinal ${side} para market ${market.marketId}.`,
        metadata: {
          strategyId: 'btc5min',
          signalId: signal.id,
          marketId: market.marketId,
          tokenId,
          confidence: signal.confidence,
          suggestedPrice,
          suggestedSize,
          reason: decision.reason,
        },
      },
    });

    return true;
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

  private resolveSuggestedSize(): number {
    const configured = this.configService.get<number>('risk.maxPositionUsdc');
    if (typeof configured === 'number' && Number.isFinite(configured) && configured > 0) {
      return configured;
    }

    return 10;
  }

  private async resolveSuggestedPrice(tokenId: string): Promise<number> {
    try {
      const midpoint = await this.clobService.getMidpoint(tokenId);
      if (Number.isFinite(midpoint) && midpoint > 0 && midpoint < 1) {
        return midpoint;
      }
    } catch {
      // fallback controlado
    }

    return 0.5;
  }
}

