import { SimulatorService } from '../src/simulator/simulator.service';

type RedisStore = Map<string, string>;

class InMemoryRedisLike {
  private readonly store: RedisStore = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  async set(key: string, value: string, _ttlSeconds?: number): Promise<void> {
    this.store.set(key, value);
  }
}

class InMemoryConfigLike {
  private readonly values: Record<string, number> = {
    'simulator.saidaMinHoldMs': 0,
    'simulator.postCloseCooldownMs': 0,
    'simulator.stopLossConfirmTicks': 1,
  };

  get<T>(path: string): T | undefined {
    return this.values[path] as T | undefined;
  }
}

class InMemoryPrismaLike {
  readonly accountStrategy = {
    findFirst: async () => null,
  };
}

interface WindowPayload {
  marketId: string;
  slug: string;
  marketStartTs: number;
  marketEndTs: number;
  currentPricePolymarket: number;
  priceToBeatPolymarket: number;
  deltaPolymarket: number;
  currentPriceBinance: number;
  priceToBeatBinance: number;
  deltaBinance: number;
  isWindowReady: boolean;
  blockedReason: null;
}

interface OrderbookEntry {
  tokenId: string;
  outcomeSide: 'UP' | 'DOWN';
  bestBid: number;
  bestAsk: number;
  bidDepthTop5: number;
  askDepthTop5: number;
  midpoint: number;
}

function clampMid(value: number): number {
  return Math.max(0.02, Math.min(0.98, Number(value.toFixed(4))));
}

async function runTradeCycle(simulator: SimulatorService, redis: InMemoryRedisLike, accountId: string, cycle: number): Promise<void> {
  const now = Date.now() + cycle * 1000;
  const marketId = `market-b2-${cycle}`;
  const yesToken = `token-yes-${cycle}`;
  const noToken = `token-no-${cycle}`;

  const entryMid = clampMid(0.58 + ((cycle % 10) * 0.02));
  const isWinCycle = cycle % 3 !== 0;
  const exitMid = isWinCycle ? clampMid(entryMid + 0.08) : clampMid(entryMid - 0.08);

  const orderbookBefore: OrderbookEntry[] = [
    {
      tokenId: yesToken,
      outcomeSide: 'UP',
      bestBid: clampMid(entryMid - 0.01),
      bestAsk: clampMid(entryMid + 0.01),
      bidDepthTop5: 500,
      askDepthTop5: 500,
      midpoint: entryMid,
    },
    {
      tokenId: noToken,
      outcomeSide: 'DOWN',
      bestBid: clampMid(1 - entryMid - 0.01),
      bestAsk: clampMid(1 - entryMid + 0.01),
      bidDepthTop5: 500,
      askDepthTop5: 500,
      midpoint: clampMid(1 - entryMid),
    },
  ];

  const baseWindow: WindowPayload = {
    marketId,
    slug: `btc-updown-5m-b2-${cycle}`,
    marketStartTs: now - 20_000,
    marketEndTs: now + 120_000,
    currentPricePolymarket: entryMid,
    priceToBeatPolymarket: entryMid,
    deltaPolymarket: 0,
    currentPriceBinance: 66_000,
    priceToBeatBinance: 65_990,
    deltaBinance: 10,
    isWindowReady: true,
    blockedReason: null,
  };

  await redis.set('btc5m:window:live', JSON.stringify(baseWindow));
  await redis.set('btc5m:orderbook:live', JSON.stringify({ marketId, entries: orderbookBefore, timestamp: Date.now() }));

  // Tick 1: inicializa referencia
  await simulator.simulationTick();

  // Tick 2: dispara BUY
  await redis.set(
    'btc5m:window:live',
    JSON.stringify({
      ...baseWindow,
      deltaBinance: 20,
      currentPriceBinance: 66_010,
    }),
  );
  await simulator.simulationTick();

  const orderbookAfter: OrderbookEntry[] = [
    {
      tokenId: yesToken,
      outcomeSide: 'UP',
      bestBid: clampMid(exitMid - 0.01),
      bestAsk: clampMid(exitMid + 0.01),
      bidDepthTop5: 500,
      askDepthTop5: 500,
      midpoint: exitMid,
    },
    {
      tokenId: noToken,
      outcomeSide: 'DOWN',
      bestBid: clampMid(1 - exitMid - 0.01),
      bestAsk: clampMid(1 - exitMid + 0.01),
      bidDepthTop5: 500,
      askDepthTop5: 500,
      midpoint: clampMid(1 - exitMid),
    },
  ];

  // Tick 3: fecha por saida segura (win) ou stop-loss (loss)
  await redis.set(
    'btc5m:window:live',
    JSON.stringify({
      ...baseWindow,
      currentPricePolymarket: exitMid,
      deltaPolymarket: isWinCycle ? 6 : -6,
      deltaBinance: isWinCycle ? 21 : 17,
      currentPriceBinance: isWinCycle ? 66_011 : 66_007,
    }),
  );
  await redis.set('btc5m:orderbook:live', JSON.stringify({ marketId, entries: orderbookAfter, timestamp: Date.now() }));
  await simulator.simulationTick();
}

async function main(): Promise<void> {
  const redis = new InMemoryRedisLike();
  const config = new InMemoryConfigLike();
  const prisma = new InMemoryPrismaLike();
  const simulator = new SimulatorService(redis as never, config as never, prisma as never);

  const accountId = 'sim-b2-batch-account';

  // Prepara dados mínimos para passar no gate de ativação.
  await redis.set(
    'btc5m:window:live',
    JSON.stringify({
      marketId: 'market-bootstrap',
      slug: 'btc-updown-5m-bootstrap',
      marketStartTs: Date.now() - 10_000,
      marketEndTs: Date.now() + 120_000,
      currentPricePolymarket: 0.6,
      priceToBeatPolymarket: 0.6,
      deltaPolymarket: 0,
      currentPriceBinance: 66_000,
      priceToBeatBinance: 65_990,
      deltaBinance: 10,
      isWindowReady: true,
      blockedReason: null,
    }),
  );
  await redis.set(
    'btc5m:orderbook:live',
    JSON.stringify({
      marketId: 'market-bootstrap',
      entries: [
        {
          tokenId: 'token-bootstrap-up',
          outcomeSide: 'UP',
          bestBid: 0.59,
          bestAsk: 0.61,
          bidDepthTop5: 100,
          askDepthTop5: 100,
          midpoint: 0.6,
        },
        {
          tokenId: 'token-bootstrap-down',
          outcomeSide: 'DOWN',
          bestBid: 0.39,
          bestAsk: 0.41,
          bidDepthTop5: 100,
          askDepthTop5: 100,
          midpoint: 0.4,
        },
      ],
      timestamp: Date.now(),
    }),
  );

  await simulator.setEnabled(accountId, true);

  const targetClosedPositions = 60;
  for (let cycle = 1; cycle <= targetClosedPositions; cycle += 1) {
    await runTradeCycle(simulator, redis, accountId, cycle);
  }

  const summary = await simulator.getSummary(accountId, 500);
  const sellTrades = summary.trades.filter((trade) => trade.side === 'SELL');

  if (sellTrades.length < 50) {
    throw new Error(`Falha: lote insuficiente. SELL registrados=${sellTrades.length}`);
  }

  const sampleForAudit = sellTrades.slice(0, 10);
  let auditPassed = 0;

  for (const trade of sampleForAudit) {
    const expectedPnl = trade.stakeUsdc * ((trade.exitPrice ?? 0) - trade.entryPrice);
    const expectedReturn = trade.stakeUsdc + expectedPnl;
    const realizedPnl = trade.netPnlUsdc ?? 0;
    const realizedReturn = trade.stakeUsdc + realizedPnl;

    const pnlDiff = Math.abs(expectedPnl - realizedPnl);
    const returnDiff = Math.abs(expectedReturn - realizedReturn);

    if (pnlDiff <= 0.0001 && returnDiff <= 0.0001) {
      auditPassed += 1;
    }
  }

  if (auditPassed < 10) {
    throw new Error(`Falha: auditoria manual assistida incompleta (${auditPassed}/10).`);
  }

  console.log(`b2_total_trades=${summary.totalTrades}`);
  console.log(`b2_closed_positions=${summary.totalClosedPositions}`);
  console.log(`b2_sell_trades=${sellTrades.length}`);
  console.log(`b2_audit_10_trades_ok=${auditPassed}/10`);
  console.log(`b2_win_rate_pct=${summary.winRatePct.toFixed(2)}`);
  console.log(`b2_net_pnl_usdc=${summary.netPnlUsdc.toFixed(4)}`);
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`verify-simulator-b2-batch: FAILED -> ${message}`);
  process.exitCode = 1;
});


