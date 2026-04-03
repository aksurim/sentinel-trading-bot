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
  get<T>(_path: string): T | undefined {
    return undefined;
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
  bestBid: number;
  bestAsk: number;
  bidDepthTop5: number;
  askDepthTop5: number;
  midpoint: number;
}

async function main(): Promise<void> {
  const redis = new InMemoryRedisLike();
  const config = new InMemoryConfigLike();
  const prisma = new InMemoryPrismaLike();
  const simulator = new SimulatorService(redis as never, config as never, prisma as never);

  const accountId = 'sim-verification-account';
  const now = Date.now();
  const marketId = 'market-test-btc5m';

  const yesToken = 'token-yes-up';
  const noToken = 'token-no-down';

  const baseWindow: WindowPayload = {
    marketId,
    slug: 'btc-updown-5m-test',
    marketStartTs: now - 20_000,
    marketEndTs: now + 120_000,
    currentPricePolymarket: 0.74,
    priceToBeatPolymarket: 0.74,
    deltaPolymarket: 0,
    currentPriceBinance: 66_000,
    priceToBeatBinance: 65_990,
    deltaBinance: 10,
    isWindowReady: true,
    blockedReason: null,
  };

  const orderbookBefore: OrderbookEntry[] = [
    {
      tokenId: yesToken,
      bestBid: 0.73,
      bestAsk: 0.75,
      bidDepthTop5: 100,
      askDepthTop5: 100,
      midpoint: 0.74,
    },
    {
      tokenId: noToken,
      bestBid: 0.25,
      bestAsk: 0.27,
      bidDepthTop5: 100,
      askDepthTop5: 100,
      midpoint: 0.26,
    },
  ];

  await redis.set('btc5m:window:live', JSON.stringify(baseWindow));
  await redis.set(
    'btc5m:orderbook:live',
    JSON.stringify({ marketId, entries: orderbookBefore, timestamp: Date.now() }),
  );

  await simulator.setEnabled(accountId, true);

  // Tick 1: inicializa referência Binance
  await simulator.simulationTick();

  // Tick 2: gap >= 6, abre BUY em MID=0.74 com stake=3.00
  await redis.set(
    'btc5m:window:live',
    JSON.stringify({
      ...baseWindow,
      deltaBinance: 20,
      currentPriceBinance: 66_010,
      deltaPolymarket: 0,
    }),
  );
  await simulator.simulationTick();

  await new Promise((resolve) => setTimeout(resolve, 2200));

  const orderbookAfter: OrderbookEntry[] = [
    {
      tokenId: yesToken,
      bestBid: 0.85,
      bestAsk: 0.87,
      bidDepthTop5: 100,
      askDepthTop5: 100,
      midpoint: 0.86,
    },
    {
      tokenId: noToken,
      bestBid: 0.13,
      bestAsk: 0.16,
      bidDepthTop5: 100,
      askDepthTop5: 100,
      midpoint: 0.145,
    },
  ];

  // Tick 3: deltaPolymarket acompanha o gap, fecha SELL em MID=0.86
  await redis.set(
    'btc5m:window:live',
    JSON.stringify({
      ...baseWindow,
      deltaBinance: 21,
      currentPriceBinance: 66_011,
      currentPricePolymarket: 0.86,
      deltaPolymarket: 6,
    }),
  );
  await redis.set(
    'btc5m:orderbook:live',
    JSON.stringify({ marketId, entries: orderbookAfter, timestamp: Date.now() }),
  );
  await simulator.simulationTick();

  const summary = await simulator.getSummary(accountId, 20);
  const buy = summary.trades.find((trade) => trade.side === 'BUY');
  const sell = summary.trades.find((trade) => trade.side === 'SELL');

  if (!buy || !sell) {
    throw new Error('Falha: BUY/SELL não foram registrados no histórico do simulador.');
  }

  const expectedReturn = 3.36;
  const expectedPnl = 0.36;
  const retorno = (sell.stakeUsdc ?? 0) + (sell.netPnlUsdc ?? 0);
  const pnl = sell.netPnlUsdc ?? 0;

  const isRetornoOk = Math.abs(retorno - expectedReturn) < 0.02;
  const isPnlOk = Math.abs(pnl - expectedPnl) < 0.02;

  if (!isRetornoOk || !isPnlOk) {
    throw new Error(
      `Falha: resultado inesperado. retorno=${retorno.toFixed(4)} pnl=${pnl.toFixed(4)}`,
    );
  }

  // Saída resumida para auditoria manual
  console.log('check_buy_sell_registrados=true');
  console.log(`check_entry_mid=${buy.entryPrice.toFixed(4)}`);
  console.log(`check_exit_mid=${(sell.exitPrice ?? 0).toFixed(4)}`);
  console.log(`check_retorno=${retorno.toFixed(4)}`);
  console.log(`check_pnl=${pnl.toFixed(4)}`);
  console.log(`check_saldo_final=${summary.balanceUsdc.toFixed(4)}`);
  console.log(`check_winrate_pct=${summary.winRatePct.toFixed(2)}`);
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`verify-simulator-trade-register: FAILED -> ${message}`);
  process.exitCode = 1;
});

