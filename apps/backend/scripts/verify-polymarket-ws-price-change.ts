import { ConfigService } from '@nestjs/config';
import { PolymarketWsService } from '../src/polymarket/websocket.service';

interface MarketCandidate {
  slug: string;
  volume24h: number;
  tokenIds: string[];
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null;
}

function getString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function getBoolean(value: unknown): boolean {
  return value === true;
}

function getNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function parseTokenIds(raw: unknown): string[] {
  const text = getString(raw);
  if (!text) {
    return [];
  }

  try {
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map((item) => getString(item))
      .filter((item): item is string => item !== null);
  } catch {
    return [];
  }
}

function extractCandidates(markets: unknown): MarketCandidate[] {
  if (!Array.isArray(markets)) {
    return [];
  }

  const candidates: MarketCandidate[] = [];

  for (const market of markets) {
    if (!isObject(market)) {
      continue;
    }

    const acceptingOrders = getBoolean(market.acceptingOrders);
    const orderBookEnabled = getBoolean(market.enableOrderBook);

    if (!acceptingOrders || !orderBookEnabled) {
      continue;
    }

    const tokenIds = parseTokenIds(market.clobTokenIds);
    if (tokenIds.length === 0) {
      continue;
    }

    const slug = getString(market.slug) ?? 'sem-slug';
    const volume24h = getNumber(market.volume24hrClob);

    candidates.push({
      slug,
      volume24h,
      tokenIds,
    });
  }

  return candidates.sort((a, b) => b.volume24h - a.volume24h);
}

async function fetchTopCandidates(): Promise<MarketCandidate[]> {
  const response = await fetch('https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=300');

  if (!response.ok) {
    throw new Error(`Falha ao consultar mercados ativos: status ${response.status}.`);
  }

  const payload = (await response.json()) as unknown;
  return extractCandidates(payload).slice(0, 6);
}

async function waitForPriceChange(
  wsService: PolymarketWsService,
  tokenIds: readonly string[],
  timeoutMs: number,
): Promise<{ received: boolean; elapsedMs: number; tokenId?: string }> {
  const start = Date.now();

  while (Date.now() - start <= timeoutMs) {
    for (const tokenId of tokenIds) {
      const snapshot = wsService.getPriceChangeSnapshot(tokenId);
      if (snapshot) {
        return {
          received: true,
          elapsedMs: Date.now() - start,
          tokenId,
        };
      }
    }

    await new Promise<void>((resolve) => setTimeout(resolve, 100));
  }

  return {
    received: false,
    elapsedMs: Date.now() - start,
  };
}

async function main(): Promise<void> {
  const candidates = await fetchTopCandidates();

  if (candidates.length === 0) {
    throw new Error('Nenhum mercado elegível para verificação de price_change foi encontrado.');
  }

  const wsUrl = process.env.WS_URL ?? 'wss://ws-subscriptions-clob.polymarket.com/ws/market';
  const configService = new ConfigService({ polymarket: { wsUrl } });
  const wsService = new PolymarketWsService(configService);

  let success = false;

  for (const candidate of candidates) {
    const tokenIds = candidate.tokenIds.slice(0, 2);
    await wsService.setSubscription(tokenIds);

    try {
      await wsService.start();
      const result = await waitForPriceChange(wsService, tokenIds, 5000);

      console.log(`candidate_slug=${candidate.slug}`);
      console.log(`candidate_volume24h=${candidate.volume24h}`);
      console.log(`candidate_tokens=${tokenIds.join(',')}`);
      console.log(`price_change_received=${result.received}`);
      console.log(`price_change_elapsed_ms=${result.elapsedMs}`);
      console.log(`price_change_token_id=${result.tokenId ?? 'N/A'}`);

      if (result.received) {
        success = true;
        break;
      }
    } finally {
      await wsService.stop();
    }
  }

  if (!success) {
    throw new Error('Nao foi recebido evento price_change dentro de 5 segundos nos candidatos testados.');
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido na verificação.';
  console.error(`verification_error=${message}`);
  process.exitCode = 1;
});

