import { ConfigService } from '@nestjs/config';
import { Btc5minAnalyzer } from '../src/strategies/btc5min/btc5min.analyzer';
import { ClobService, OrderBookView } from '../src/polymarket/clob.service';
import { RedisService } from '../src/redis/redis.service';

interface MockResponseShape {
  ok: boolean;
  json(): Promise<unknown>;
}

class MockConfigService {
  get<T = string>(key: string): T | undefined {
    if (key === 'polymarket.gammaApi') {
      return 'https://gamma-api.polymarket.com' as T;
    }

    return undefined;
  }
}

class MockRedisService {
  async get(key: string): Promise<string | null> {
    if (key === 'btc:price:live') {
      // +0.25% vs reference(100000) => Sinal 1 bullish
      return JSON.stringify(100250);
    }

    return null;
  }
}

class MockClobService {
  async getOrderBook(_tokenId: string): Promise<OrderBookView> {
    return {
      market: 'mkt-test',
      assetId: 'yes-test',
      timestamp: new Date().toISOString(),
      bids: [
        { price: '0.50', size: '200' },
        { price: '0.49', size: '180' },
        { price: '0.48', size: '160' },
        { price: '0.47', size: '120' },
        { price: '0.46', size: '90' },
      ],
      asks: [
        { price: '0.51', size: '40' },
        { price: '0.52', size: '35' },
        { price: '0.53', size: '30' },
        { price: '0.54', size: '25' },
        { price: '0.55', size: '20' },
      ],
    };
  }
}

function buildKline(
  openTime: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number,
): unknown[] {
  return [
    openTime,
    open.toFixed(2),
    high.toFixed(2),
    low.toFixed(2),
    close.toFixed(2),
    volume.toFixed(6),
    openTime + 60_000 - 1,
  ];
}

function buildBullishKlines(baseOpenTime: number): unknown[] {
  const closes = [100000, 100020, 100040, 100060, 100080, 100100, 100140, 100200, 100250, 100551];
  const volumes = [100, 95, 98, 102, 99, 101, 104, 108, 110, 240];

  const rows: unknown[] = [];
  for (let i = 0; i < closes.length; i += 1) {
    const previousClose = i === 0 ? closes[i] - 10 : closes[i - 1];
    const open = previousClose;
    const close = closes[i];
    const high = Math.max(open, close) + 12;
    const low = Math.min(open, close) - 12;
    const openTime = baseOpenTime + i * 60_000;

    rows.push(buildKline(openTime, open, high, low, close, volumes[i]));
  }

  return rows;
}

function createMockResponse(payload: unknown): MockResponseShape {
  return {
    ok: true,
    async json(): Promise<unknown> {
      return payload;
    },
  };
}

async function main(): Promise<void> {
  const now = Date.now();
  const endDate = new Date(now + 220_000).toISOString();
  const startDate = new Date(now - 180_000).toISOString();

  const gammaPayload = [
    {
      markets: [
        {
          id: 'mkt-test',
          clobTokenIds: '["yes-test","no-test"]',
          outcomes: '["Yes","No"]',
          endDate,
          startDate,
          reference_price: '100000',
        },
      ],
    },
  ];

  const klinePayload = buildBullishKlines(now - 10 * 60_000);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit): Promise<Response> => {
    void init;

    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.includes('/events?active=true&closed=false')) {
      return createMockResponse(gammaPayload) as unknown as Response;
    }

    if (url.includes('/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=10')) {
      return createMockResponse(klinePayload) as unknown as Response;
    }

    if (url.includes('/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=1&startTime=')) {
      return createMockResponse([klinePayload[0]]) as unknown as Response;
    }

    throw new Error(`Fetch mock sem rota para URL: ${url}`);
  }) as typeof fetch;

  try {
    const analyzer = new Btc5minAnalyzer(
      new MockConfigService() as unknown as ConfigService,
      new MockRedisService() as unknown as RedisService,
      new MockClobService() as unknown as ClobService,
    );

    const result = await analyzer.analyze('mkt-test');

    const checkAnalyzeShape =
      result !== null &&
      typeof result === 'object' &&
      (result.direction === 'UP' || result.direction === 'DOWN' || result.direction === 'SKIP') &&
      typeof result.confidence === 'number';

    const checkConfidenceRange = result.confidence >= 0 && result.confidence <= 1;
    const checkDirectionOnBullishMove = result.direction === 'UP';

    // evidencias de verificação para checklist
    console.log(`check_analyze_shape=${checkAnalyzeShape}`);
    console.log(`check_confidence_range=${checkConfidenceRange}`);
    console.log(`check_bullish_two_candles_direction_up=${checkDirectionOnBullishMove}`);
    console.log(`direction=${result.direction}`);
    console.log(`confidence=${result.confidence.toFixed(4)}`);

    if (!checkAnalyzeShape || !checkConfidenceRange || !checkDirectionOnBullishMove) {
      process.exitCode = 1;
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

void main();

