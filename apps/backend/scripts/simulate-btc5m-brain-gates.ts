import { Btc5minBrainAnalyzerService } from '../src/strategies/btc5min/btc5min-brain-analyzer.service';

type RedisMap = Record<string, string>;

class MockRedisService {
  constructor(private readonly map: RedisMap) {}

  async get(key: string): Promise<string | null> {
    return this.map[key] ?? null;
  }
}

interface ActiveBtc5minMarket {
  marketId: string;
  yesTokenId: string;
  noTokenId: string;
  endsAt: string;
}

function buildWindowSnapshot(params: {
  marketId: string;
  slug: string;
  secondsRemaining: number;
  isWindowReady: boolean;
  blockedReason: 'AGUARDANDO_NOVA_JANELA' | 'AGUARDANDO_CAPTURA_BEAT' | null;
  deltaPolymarket: number | null;
  deltaBinance: number | null;
}): Record<string, unknown> {
  const now = Date.now();
  const marketEndTs = now + params.secondsRemaining * 1000;
  const marketStartTs = marketEndTs - 300_000;

  return {
    marketId: params.marketId,
    slug: params.slug,
    marketStartTs,
    marketEndTs,
    currentPricePolymarket: 66500,
    priceToBeatPolymarket: 66490,
    deltaPolymarket: params.deltaPolymarket,
    currentPriceBinance: 66510,
    priceToBeatBinance: 66492,
    deltaBinance: params.deltaBinance,
    isWindowReady: params.isWindowReady,
    blockedReason: params.blockedReason,
    updatedAt: now,
  };
}

function buildOrderbookSnapshot(marketId: string, imbalancePct: number, spread = '0.01'): Record<string, unknown> {
  return {
    marketId,
    marketKey: 'btc-updown-5m',
    strategyId: 'btc5min',
    timestamp: Date.now(),
    entries: [
      {
        tokenId: 'yes-token',
        spread,
        imbalancePct,
      },
      {
        tokenId: 'no-token',
        spread,
        imbalancePct,
      },
    ],
  };
}

async function main(): Promise<void> {
  const store: RedisMap = {};
  const redis = new MockRedisService(store);
  const analyzer = new Btc5minBrainAnalyzerService(redis as never);

  const marketA: ActiveBtc5minMarket = {
    marketId: 'market-a',
    yesTokenId: 'yes-token',
    noTokenId: 'no-token',
    endsAt: new Date(Date.now() + 300_000).toISOString(),
  };

  // Cenario B: inicio no meio da janela -> deve bloquear entrada.
  store['btc5m:window:live'] = JSON.stringify(
    buildWindowSnapshot({
      marketId: marketA.marketId,
      slug: 'btc-updown-5m-market-a',
      secondsRemaining: 180,
      isWindowReady: false,
      blockedReason: 'AGUARDANDO_NOVA_JANELA',
      deltaPolymarket: null,
      deltaBinance: null,
    }),
  );
  store['btc5m:orderbook:live'] = JSON.stringify(buildOrderbookSnapshot(marketA.marketId, 12));

  const blockedDecision = await analyzer.analyze(marketA);
  if (blockedDecision.action !== 'HOLD') {
    throw new Error('Falha no cenario B: esperado HOLD quando iniciar no meio da janela.');
  }

  const marketB: ActiveBtc5minMarket = {
    marketId: 'market-b',
    yesTokenId: 'yes-token',
    noTokenId: 'no-token',
    endsAt: new Date(Date.now() + 300_000).toISOString(),
  };

  // Cenario A: antes da janela operacional (>= 4:01) -> HOLD.
  store['btc5m:window:live'] = JSON.stringify(
    buildWindowSnapshot({
      marketId: marketB.marketId,
      slug: 'btc-updown-5m-market-b',
      secondsRemaining: 245,
      isWindowReady: true,
      blockedReason: null,
      deltaPolymarket: 1,
      deltaBinance: 14,
    }),
  );
  store['btc5m:orderbook:live'] = JSON.stringify(buildOrderbookSnapshot(marketB.marketId, 12));

  const beforeWindowDecision = await analyzer.analyze(marketB);
  if (beforeWindowDecision.action !== 'HOLD') {
    throw new Error('Falha no cenario A: esperado HOLD antes da janela 4:00.');
  }

  // Cenario C: apos virada + capturas validas, com consistencia de 2 ticks -> ENTER.
  store['btc5m:window:live'] = JSON.stringify(
    buildWindowSnapshot({
      marketId: marketB.marketId,
      slug: 'btc-updown-5m-market-b',
      secondsRemaining: 180,
      isWindowReady: true,
      blockedReason: null,
      deltaPolymarket: 2,
      deltaBinance: 16,
    }),
  );
  store['btc5m:orderbook:live'] = JSON.stringify(buildOrderbookSnapshot(marketB.marketId, 10));

  const consistency1 = await analyzer.analyze(marketB);
  const consistency2 = await analyzer.analyze(marketB);

  if (consistency1.action !== 'HOLD') {
    throw new Error('Falha no cenario C: primeiro tick deveria aguardar consistencia (HOLD).');
  }

  if (consistency2.action !== 'ENTER_BUY_YES') {
    throw new Error('Falha no cenario C: esperado ENTER_BUY_YES apos consistencia e janela pronta.');
  }

  console.log('SIM_OK: cenario A/B/C validados para gate operacional do brain v1.');
  console.log(`- B (inicio no meio): ${blockedDecision.action}`);
  console.log(`- A (antes da janela): ${beforeWindowDecision.action}`);
  console.log(`- C (apos virada e capturas): ${consistency2.action}`);
}

void main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`SIM_FAIL: ${message}`);
  process.exit(1);
});

