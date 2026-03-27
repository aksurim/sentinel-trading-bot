import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { SignalBusService } from '../src/strategies/signal-bus.service';

interface GammaMarket {
  id?: string;
  slug?: string;
  question?: string;
  clobTokenIds?: string;
  outcomes?: string;
  endDate?: string;
}

interface GammaEvent {
  slug?: string;
  markets?: GammaMarket[];
}

interface TradingSignalPayload {
  id: string;
  strategyId: string;
  accountId: string;
  marketId: string;
  tokenId: string;
  side: 'BUY_YES' | 'BUY_NO';
  direction: 'UP' | 'DOWN' | 'SKIP';
  confidence: number;
  strength: number;
  suggestedSize: number;
  orderType: 'FOK';
  expiresAt: number;
  createdAt: number;
  metadata: Record<string, unknown>;
  [key: string]: unknown;
}

function parseStringArray(value: unknown): string[] {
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

function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function isBtc5MinText(value: string): boolean {
  const text = normalizeText(value);
  const hasBitcoin = text.includes('bitcoin') || text.includes('btc');
  const hasFiveMinute = text.includes('5min') || text.includes('5-min') || text.includes('5 min');
  return hasBitcoin && hasFiveMinute;
}

async function findActiveBtc5MinToken(): Promise<{ marketId: string; tokenId: string }> {
  const response = await fetch('https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=100');
  if (!response.ok) {
    throw new Error(`Falha ao consultar mercados ativos na Gamma API: ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  if (!Array.isArray(payload)) {
    throw new Error('Resposta da Gamma API em formato inesperado.');
  }

  let fallback: { marketId: string; tokenId: string } | null = null;

  for (const entry of payload) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }

    const market = entry as GammaMarket;
    const marketText = `${market.slug ?? ''} ${market.question ?? ''}`;
    const tokenIds = parseStringArray(market.clobTokenIds);
    const outcomes = parseStringArray(market.outcomes).map((value) => value.toLowerCase());
    const yesIndex = outcomes.findIndex((value) => value === 'yes');
    const tokenId = yesIndex >= 0 ? tokenIds[yesIndex] : tokenIds[0];

    if (!market.id || !tokenId) {
      continue;
    }

    if (!fallback) {
      fallback = {
        marketId: market.id,
        tokenId,
      };
    }

    if (!isBtc5MinText(marketText)) {
      continue;
    }

    return {
      marketId: market.id,
      tokenId,
    };
  }

  if (fallback) {
    return fallback;
  }

  throw new Error('Nao foi possivel localizar mercado ativo com token valido para validacao DRY_RUN.');
}

async function main(): Promise<void> {
  process.env.DRY_RUN = 'true';

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const prisma = app.get(PrismaService);
    const signalBus = app.get(SignalBusService);

    const account = await prisma.account.findFirst({
      orderBy: { createdAt: 'desc' },
      select: { id: true, isActive: true },
    });

    if (!account) {
      throw new Error('Nenhuma conta encontrada para validacao DRY_RUN.');
    }

    if (!account.isActive) {
      await prisma.account.update({
        where: { id: account.id },
        data: { isActive: true },
      });
    }

    const market = await findActiveBtc5MinToken();

    const signalId = randomUUID();
    const signal: TradingSignalPayload = {
      id: signalId,
      strategyId: 'btc5min',
      accountId: account.id,
      marketId: market.marketId,
      tokenId: market.tokenId,
      side: 'BUY_YES',
      direction: 'UP',
      confidence: 0.81,
      strength: 0.81,
      suggestedSize: 1,
      orderType: 'FOK',
      createdAt: Date.now(),
      expiresAt: Date.now() + 30_000,
      metadata: {
        analysis: {
          signals: {
            lagArbitrage: { strength: 0.8 },
            momentumTecnico: { strength: 0.75 },
            orderbookImbalance: { strength: 0.7 },
            tempoRestante: { strength: 0.9 },
          },
        },
      },
    };

    await signalBus.publishToAll(signal);

    // Aguarda executor processar e persistir BotLog TRADE.
    await new Promise((resolve) => setTimeout(resolve, 3_000));

    const recentTradeLogs = await prisma.botLog.findMany({
      where: { level: 'TRADE' },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const signalLog = recentTradeLogs.find((log) => {
      if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
        return false;
      }
      const metadata = log.metadata as Record<string, unknown>;
      return metadata.signalId === signalId;
    });

    if (!signalLog || !signalLog.metadata || typeof signalLog.metadata !== 'object' || Array.isArray(signalLog.metadata)) {
      throw new Error('Nao foi encontrado BotLog TRADE auditavel para o sinal de teste.');
    }

    const metadata = signalLog.metadata as Record<string, unknown>;
    const hasRequiredAuditFields =
      metadata.priceSource === 'polymarket:midpoint' &&
      typeof metadata.midpointAtDecision === 'number' &&
      typeof metadata.feeRateBps === 'number' &&
      Object.prototype.hasOwnProperty.call(metadata, 'orderbookSnapshot');

    const hardcodedCount = recentTradeLogs.reduce((count, log) => {
      if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
        return count;
      }
      const entry = log.metadata as Record<string, unknown>;
      const midpoint = entry.midpointAtDecision;
      if (midpoint === 0.5 || midpoint === '0.5' || midpoint === '0.50') {
        return count + 1;
      }
      return count;
    }, 0);

    console.log(
      JSON.stringify(
        {
          dryRunAuditCheck: hasRequiredAuditFields,
          signalId,
          priceSource: metadata.priceSource,
          midpointAtDecision: metadata.midpointAtDecision,
          feeRateBps: metadata.feeRateBps,
          hasOrderbookSnapshot: Object.prototype.hasOwnProperty.call(metadata, 'orderbookSnapshot'),
          hardcodedMidpointHitsInRecentTradeLogs: hardcodedCount,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});






