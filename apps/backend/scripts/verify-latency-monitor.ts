import { ConfigService } from '@nestjs/config';
import { ClobService } from '../src/polymarket/clob.service';
import { PolyStreamService } from '../src/polymarket/poly-stream.service';
import { PolymarketWsService } from '../src/polymarket/websocket.service';
import { RedisService } from '../src/redis/redis.service';
import { LatencyMonitorService } from '../src/strategies/btc5min/latency-monitor.service';

interface MockResponseShape {
  ok: boolean;
  json(): Promise<unknown>;
}

class MockConfigService {
  private readonly values: Record<string, number | string> = {
	'polymarket.gammaApi': 'https://gamma-api.polymarket.com',
	'latency.loopIntervalMs': 2000,
	'latency.minDivergencePct': 0.1,
	'latency.minViableMs': 800,
	'latency.executionTimeMs': 200,
	'latency.historySize': 100,
  };

  get<T = string>(key: string): T | undefined {
	return this.values[key] as T | undefined;
  }
}

class MockRedisService {
  private readonly store = new Map<string, string>();

  async set(key: string, value: string): Promise<void> {
	this.store.set(key, value);
  }

  async get(key: string): Promise<string | null> {
	if (key === 'btc:price:live' && !this.store.has(key)) {
	  this.store.set(key, JSON.stringify(100000));
	}

	return this.store.get(key) ?? null;
  }

  setLivePrice(price: number): void {
	this.store.set('btc:price:live', JSON.stringify(price));
  }

  read(key: string): string | undefined {
	return this.store.get(key);
  }
}

class MockClobService {
  private midpoint = 0.5;

  async getMidpoint(_tokenId: string): Promise<number> {
	return this.midpoint;
  }

  setMidpoint(value: number): void {
	this.midpoint = value;
  }
}

class MockPolyStreamService {
  getStatus(): { subscribedAssets: string[] } {
	return { subscribedAssets: [] };
  }
}

class MockPolymarketWsService {
  getPriceChangeSnapshot(_assetId: string): null {
	return null;
  }

  getBestBidAskSnapshot(_assetId: string): null {
	return null;
  }

  getLastTradeSnapshot(_assetId: string): null {
	return null;
  }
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
  const gammaPayload = [
	{
	  slug: 'bitcoin-price-5-minutes',
	  markets: [
		{
		  id: 'mkt-latency-test',
		  slug: 'bitcoin-up-or-down-5-min',
		  question: 'Bitcoin up or down in 5 minutes?',
		  clobTokenIds: '["yes-token-test","no-token-test"]',
		  outcomes: '["Yes","No"]',
		  endDate: new Date(Date.now() + 180000).toISOString(),
		},
	  ],
	},
  ];

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit): Promise<Response> => {
	void init;

	const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
	if (url.includes('/events?active=true&closed=false')) {
	  return createMockResponse(gammaPayload) as unknown as Response;
	}

	throw new Error(`Fetch mock sem rota para URL: ${url}`);
  }) as typeof fetch;

  try {
	const configService = new MockConfigService() as unknown as ConfigService;
	const redisService = new MockRedisService();
	const clobService = new MockClobService();
	const polyStreamService = new MockPolyStreamService();
	const polymarketWsService = new MockPolymarketWsService();

	const monitor = new LatencyMonitorService(
	  configService,
	  clobService as unknown as ClobService,
	  polyStreamService as unknown as PolyStreamService,
	  polymarketWsService as unknown as PolymarketWsService,
	  redisService as unknown as RedisService,
	);

	await monitor.onApplicationBootstrap();

	redisService.setLivePrice(100050);
	clobService.setMidpoint(0.5002);

	await new Promise((resolve) => setTimeout(resolve, 2300));

	const currentLag = Number(redisService.read('lag:current') ?? '0');
	const viableValue = redisService.read('lag:viable') ?? 'false';

	const checkCurrentExists = Number.isFinite(currentLag);
	const checkViableBelowThreshold = currentLag < 800 && viableValue === 'false';

	console.log(`check_lag_current_written=${checkCurrentExists}`);
	console.log(`lag_current_ms=${currentLag}`);
	console.log(`lag_viable_value=${viableValue}`);
	console.log(`check_viable_false_when_lag_below_800=${checkViableBelowThreshold}`);

	const lagData = await monitor.getLagData();
	console.log(`lag_data_is_viable=${lagData.isViable}`);
	console.log(`lag_data_current_ms=${lagData.currentLagMs}`);

	await monitor.onApplicationShutdown();

	if (!checkCurrentExists || !checkViableBelowThreshold) {
	  process.exitCode = 1;
	}
  } finally {
	globalThis.fetch = originalFetch;
  }
}

void main();

