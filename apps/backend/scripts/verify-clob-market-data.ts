import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { ClobService } from '../src/polymarket/clob.service';

interface EventMarketCandidate {
  tokenId: string;
  eventSlug: string;
  question: string;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractCandidateFromMarketObject(
  marketItem: JsonObject,
  eventSlug: string,
  requireFiveMinutes: boolean,
): EventMarketCandidate | null {
  const question = getString(marketItem.question) ?? '';
  const marketSlug = (getString(marketItem.slug) ?? '').toLowerCase();
  const questionLower = question.toLowerCase();
  const eventSlugLower = eventSlug.toLowerCase();
  const isBtc =
    eventSlugLower.includes('btc') ||
    eventSlugLower.includes('bitcoin') ||
    marketSlug.includes('btc') ||
    marketSlug.includes('bitcoin') ||
    questionLower.includes('btc') ||
    questionLower.includes('bitcoin');

  if (!isBtc) {
    return null;
  }

  const looksLikeFiveMinutes =
    eventSlugLower.includes('5min') ||
    eventSlugLower.includes('5-min') ||
    eventSlugLower.includes('5-minute') ||
    eventSlugLower.includes('5 minutes') ||
    marketSlug.includes('5min') ||
    marketSlug.includes('5-min') ||
    marketSlug.includes('5-minute') ||
    marketSlug.includes('5 minutes') ||
    questionLower.includes('5 minute') ||
    questionLower.includes('5 minutes');

  const startDate = getString(marketItem.startDate);
  const endDate = getString(marketItem.endDate);
  let isShortDuration = false;

  if (startDate && endDate) {
    const startMs = Date.parse(startDate);
    const endMs = Date.parse(endDate);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      const durationMinutes = (endMs - startMs) / 60000;
      isShortDuration = durationMinutes <= 6;
    }
  }

  if (requireFiveMinutes && !looksLikeFiveMinutes && !isShortDuration) {
    return null;
  }

  const acceptingOrders = getBoolean(marketItem.acceptingOrders) === true;
  const orderBookEnabled = getBoolean(marketItem.enableOrderBook) === true;

  if (!acceptingOrders || !orderBookEnabled) {
    return null;
  }

  const tokenIds = parseTokenIds(marketItem.clobTokenIds);
  if (tokenIds.length === 0) {
    return null;
  }

  return {
    tokenId: tokenIds[0],
    eventSlug: eventSlugLower,
    question,
  };
}

function getString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function getBoolean(value: unknown): boolean | null {
  if (typeof value !== 'boolean') {
    return null;
  }

  return value;
}

function parseTokenIds(rawTokenIds: unknown): string[] {
  const asString = getString(rawTokenIds);
  if (!asString) {
    return [];
  }

  try {
    const parsed = JSON.parse(asString) as unknown;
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

function findBtc5MinCandidate(events: unknown, requireFiveMinutes: boolean): EventMarketCandidate | null {
  if (!Array.isArray(events)) {
    return null;
  }

  for (const eventItem of events) {
    if (!isObject(eventItem)) {
      continue;
    }

    const eventSlug = (getString(eventItem.slug) ?? '').toLowerCase();
    const markets = eventItem.markets;

    if (!Array.isArray(markets)) {
      continue;
    }

    for (const marketItem of markets) {
      if (!isObject(marketItem)) {
        continue;
      }

      const candidate = extractCandidateFromMarketObject(marketItem, eventSlug, requireFiveMinutes);
      if (candidate) {
        return candidate;
      }
    }
  }

  return null;
}

function findBtc5MinCandidateFromMarkets(
  markets: unknown,
  requireFiveMinutes: boolean,
): EventMarketCandidate | null {
  if (!Array.isArray(markets)) {
    return null;
  }

  for (const marketItem of markets) {
    if (!isObject(marketItem)) {
      continue;
    }

    const eventSlug = getString(marketItem.eventSlug) ?? '';
    const candidate = extractCandidateFromMarketObject(marketItem, eventSlug, requireFiveMinutes);
    if (candidate) {
      return candidate;
    }
  }

  return null;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Falha ao consultar ${url}: status ${response.status}.`);
  }

  return response.json() as Promise<unknown>;
}

async function main(): Promise<void> {
  let candidate: EventMarketCandidate | null = null;
  let candidateType = 'btc_5min';

  try {
    const markets = await fetchJson(
      'https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=200',
    );
    candidate = findBtc5MinCandidateFromMarkets(markets, true);
  } catch {
    // Fallback para o endpoint de eventos quando markets nao estiver disponivel.
  }

  if (!candidate) {
    const events = await fetchJson('https://gamma-api.polymarket.com/events?active=true&closed=false&limit=100');
    candidate = findBtc5MinCandidate(events, true);
  }

  if (!candidate) {
    candidateType = 'btc_geral';

    try {
      const markets = await fetchJson(
        'https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=200',
      );
      candidate = findBtc5MinCandidateFromMarkets(markets, false);
    } catch {
      // Mantem fallback para events abaixo.
    }
  }

  if (!candidate) {
    const events = await fetchJson('https://gamma-api.polymarket.com/events?active=true&closed=false&limit=100');
    candidate = findBtc5MinCandidate(events, false);
  }

  if (!candidate) {
    throw new Error('Nao foi encontrado mercado BTC 5min ativo com tokenId valido.');
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const clobService = app.get(ClobService);

    const midpoint = await clobService.getMidpoint(candidate.tokenId);
    const orderBook = await clobService.getOrderBook(candidate.tokenId);

    const midpointInRange = midpoint >= 0 && midpoint <= 1;

    console.log(`token_id=${candidate.tokenId}`);
    console.log(`candidate_type=${candidateType}`);
    console.log(`event_slug=${candidate.eventSlug}`);
    console.log(`question=${candidate.question}`);
    console.log(`midpoint=${midpoint}`);
    console.log(`midpoint_in_range=${midpointInRange}`);
    console.log(`bids_is_array=${Array.isArray(orderBook.bids)}`);
    console.log(`asks_is_array=${Array.isArray(orderBook.asks)}`);
    console.log(`bids_count=${orderBook.bids.length}`);
    console.log(`asks_count=${orderBook.asks.length}`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido na verificacao.';
  console.error(`verification_error=${message}`);
  process.exitCode = 1;
});




