import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import Redis from 'ioredis';

interface WindowSnapshot {
  marketId: string;
  slug: string;
  marketStartTs: number;
  marketEndTs: number;
  currentPricePolymarket: number | null;
  priceToBeatPolymarket: number | null;
  deltaPolymarket: number | null;
  capturedAtPolymarket: number | null;
  currentPriceBinance: number | null;
  priceToBeatBinance: number | null;
  deltaBinance: number | null;
  capturedAtBinance: number | null;
  isWindowReady: boolean;
  blockedReason: 'AGUARDANDO_NOVA_JANELA' | 'AGUARDANDO_CAPTURA_BEAT' | null;
  updatedAt: number;
}

interface OrderbookEntry {
  tokenId: string;
  bestBid: string;
  bestAsk: string;
  spread: string;
  midpoint: number;
  bidDepthTop5: number;
  askDepthTop5: number;
  imbalancePct: number;
  timestamp: number;
}

interface OrderbookLivePayload {
  marketId: string;
  marketKey: string;
  strategyId: string;
  timestamp: number;
  entries: OrderbookEntry[];
}

interface CollectorConfig {
  maxMarkets: number;
  sampleMs: number;
  startCountdownSec: number;
  stopCountdownSec: number;
  durationSeconds: number | null;
}

interface TokenMovement {
  tokenId: string;
  midpoint: number;
  spread: number;
  imbalancePct: number;
  deltaMidpoint: number | null;
  deltaSpread: number | null;
  deltaImbalancePct: number | null;
}

interface SampleRow {
  ts: number;
  iso: string;
  marketId: string;
  slug: string;
  secondsRemaining: number;
  inTradeWindow: boolean;
  isWindowReady: boolean;
  blockedReason: string | null;
  deltaPolymarket: number | null;
  deltaBinance: number | null;
  deltaGap: number | null;
  deltaGapAbs: number | null;
  orderbook: {
    spreadAvg: number | null;
    imbalanceAvg: number | null;
    bidDepthSum: number;
    askDepthSum: number;
    tokens: TokenMovement[];
  };
}

interface MarketSummary {
  marketId: string;
  slug: string;
  marketStartTs: number;
  marketEndTs: number;
  samplesInWindow: number;
  readySamples: number;
  gapAbsOver10: number;
  gapAbsOver20: number;
  avgGapAbs: number | null;
  maxGapAbs: number | null;
  avgSpread: number | null;
  avgImbalanceAbs: number | null;
  note: string;
}

interface StudyOutput {
  generatedAt: string;
  config: CollectorConfig;
  markets: MarketSummary[];
  samples: SampleRow[];
}

interface PersistResult {
  summaryPath: string;
  rawPath: string;
}

function parseIntArg(name: string, fallback: number): number {
  const arg = process.argv.find((value) => value.startsWith(`--${name}=`));
  if (!arg) {
    return fallback;
  }

  const parsed = Number.parseInt(arg.split('=')[1] ?? '', 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return parsed;
}

function parseOptionalIntArg(name: string): number | null {
  const arg = process.argv.find((value) => value.startsWith(`--${name}=`));
  if (!arg) {
    return null;
  }

  const parsed = Number.parseInt(arg.split('=')[1] ?? '', 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function parseWindowSnapshot(raw: string | null): WindowSnapshot | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.marketId !== 'string' || typeof parsed.slug !== 'string') {
      return null;
    }

    const startTs = toFiniteNumber(parsed.marketStartTs);
    const endTs = toFiniteNumber(parsed.marketEndTs);
    const updatedAt = toFiniteNumber(parsed.updatedAt);

    if (startTs === null || endTs === null || updatedAt === null) {
      return null;
    }

    return {
      marketId: parsed.marketId,
      slug: parsed.slug,
      marketStartTs: startTs,
      marketEndTs: endTs,
      currentPricePolymarket: toFiniteNumber(parsed.currentPricePolymarket),
      priceToBeatPolymarket: toFiniteNumber(parsed.priceToBeatPolymarket),
      deltaPolymarket: toFiniteNumber(parsed.deltaPolymarket),
      capturedAtPolymarket: toFiniteNumber(parsed.capturedAtPolymarket),
      currentPriceBinance: toFiniteNumber(parsed.currentPriceBinance),
      priceToBeatBinance: toFiniteNumber(parsed.priceToBeatBinance),
      deltaBinance: toFiniteNumber(parsed.deltaBinance),
      capturedAtBinance: toFiniteNumber(parsed.capturedAtBinance),
      isWindowReady: parsed.isWindowReady === true,
      blockedReason:
        parsed.blockedReason === 'AGUARDANDO_NOVA_JANELA' ||
        parsed.blockedReason === 'AGUARDANDO_CAPTURA_BEAT'
          ? parsed.blockedReason
          : null,
      updatedAt,
    };
  } catch {
    return null;
  }
}

function parseOrderbookPayload(raw: string | null): OrderbookLivePayload | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.marketId !== 'string' || !Array.isArray(parsed.entries)) {
      return null;
    }

    const entries: OrderbookEntry[] = [];
    for (const entryRaw of parsed.entries) {
      if (!entryRaw || typeof entryRaw !== 'object') {
        continue;
      }

      const entry = entryRaw as Record<string, unknown>;
      if (typeof entry.tokenId !== 'string') {
        continue;
      }

      const midpoint = toFiniteNumber(entry.midpoint) ?? 0;
      const bidDepthTop5 = toFiniteNumber(entry.bidDepthTop5) ?? 0;
      const askDepthTop5 = toFiniteNumber(entry.askDepthTop5) ?? 0;
      const imbalancePct = toFiniteNumber(entry.imbalancePct) ?? 0;
      const timestamp = toFiniteNumber(entry.timestamp) ?? Date.now();

      entries.push({
        tokenId: entry.tokenId,
        bestBid: typeof entry.bestBid === 'string' ? entry.bestBid : '0',
        bestAsk: typeof entry.bestAsk === 'string' ? entry.bestAsk : '0',
        spread: typeof entry.spread === 'string' ? entry.spread : '0',
        midpoint,
        bidDepthTop5,
        askDepthTop5,
        imbalancePct,
        timestamp,
      });
    }

    return {
      marketId: parsed.marketId,
      marketKey: typeof parsed.marketKey === 'string' ? parsed.marketKey : 'btc-updown-5m',
      strategyId: typeof parsed.strategyId === 'string' ? parsed.strategyId : 'btc5min',
      timestamp: toFiniteNumber(parsed.timestamp) ?? Date.now(),
      entries,
    };
  } catch {
    return null;
  }
}

function mean(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((acc, value) => acc + value, 0) / values.length;
}

function max(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return Math.max(...values);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
  const config: CollectorConfig = {
    maxMarkets: Math.max(1, parseIntArg('max-markets', 3)),
    sampleMs: Math.max(250, parseIntArg('sample-ms', 1000)),
    startCountdownSec: Math.max(0, parseIntArg('start-countdown', 240)),
    stopCountdownSec: Math.max(0, parseIntArg('stop-countdown', 75)),
    durationSeconds: parseOptionalIntArg('duration-seconds'),
  };

  if (config.stopCountdownSec > config.startCountdownSec) {
    throw new Error('--stop-countdown deve ser menor ou igual ao --start-countdown.');
  }

  const redisUrl = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
  });

  const startedAt = Date.now();
  const samples: SampleRow[] = [];
  const marketMap = new Map<string, MarketSummary>();
  const seenMarketOrder: string[] = [];
  const previousByToken = new Map<string, TokenMovement>();
  let interrupted = false;

  const computeSummaries = (): MarketSummary[] => {
    for (const summary of marketMap.values()) {
      const marketSamples = samples.filter((sample) => sample.marketId === summary.marketId);
      const gapAbsValues = marketSamples
        .map((sample) => sample.deltaGapAbs)
        .filter((value): value is number => value !== null);
      const spreadValues = marketSamples
        .map((sample) => sample.orderbook.spreadAvg)
        .filter((value): value is number => value !== null);
      const imbalanceAbsValues = marketSamples
        .map((sample) => sample.orderbook.imbalanceAvg)
        .filter((value): value is number => value !== null)
        .map((value) => Math.abs(value));

      summary.avgGapAbs = mean(gapAbsValues);
      summary.maxGapAbs = max(gapAbsValues);
      summary.avgSpread = mean(spreadValues);
      summary.avgImbalanceAbs = mean(imbalanceAbsValues);

      if (summary.samplesInWindow === 0) {
        summary.note = 'Sem amostras no recorte de countdown configurado.';
      } else if (summary.gapAbsOver20 > 0) {
        summary.note = 'Ha frames com gapAbs>=20 para avaliacao da estrategia 1.';
      } else {
        summary.note = 'Gap forte nao observado neste mercado com recorte atual.';
      }
    }

    return Array.from(marketMap.values()).sort((a, b) => a.marketStartTs - b.marketStartTs);
  };

  const persistOutput = async (): Promise<PersistResult> => {
    const output: StudyOutput = {
      generatedAt: new Date().toISOString(),
      config,
      markets: computeSummaries(),
      samples,
    };

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outDir = join(process.cwd(), 'tmp');
    await mkdir(outDir, { recursive: true });

    const statusSuffix = interrupted ? '.partial' : '';
    const summaryPath = join(outDir, `btc5m-window-study-${stamp}${statusSuffix}.summary.json`);
    const rawPath = join(outDir, `btc5m-window-study-${stamp}${statusSuffix}.raw.json`);

    const lightweight = {
      generatedAt: output.generatedAt,
      config: output.config,
      markets: output.markets,
      sampleCount: output.samples.length,
      interrupted,
    };

    await writeFile(summaryPath, JSON.stringify(lightweight, null, 2), 'utf8');
    await writeFile(rawPath, JSON.stringify(output, null, 2), 'utf8');

    return { summaryPath, rawPath };
  };

  const shutdownWithPartialSave = (): void => {
    interrupted = true;
    console.log('\n[collector] Interrupcao detectada. Salvando resultado parcial...');

    void (async () => {
      try {
        await redis.quit();
      } catch {
        // ignora erro ao encerrar redis durante interrupcao
      }

      const persisted = await persistOutput();
      console.log(`[collector] Summary parcial salvo em: ${persisted.summaryPath}`);
      console.log(`[collector] Raw parcial salvo em: ${persisted.rawPath}`);
      process.exit(0);
    })();
  };

  process.once('SIGINT', shutdownWithPartialSave);
  process.once('SIGTERM', shutdownWithPartialSave);

  console.log('[collector] Iniciando coleta BTC5m.');
  console.log(
    `[collector] janela countdown: ${config.startCountdownSec}s ate ${config.stopCountdownSec}s | maxMarkets=${config.maxMarkets}`,
  );

  while (true) {
    const now = Date.now();

    if (config.durationSeconds !== null && now - startedAt >= config.durationSeconds * 1000) {
      console.log('[collector] Encerrando por duracao configurada.');
      break;
    }

    const [windowRaw, bookRaw] = await Promise.all([
      redis.get('btc5m:window:live'),
      redis.get('btc5m:orderbook:live'),
    ]);

    const windowSnapshot = parseWindowSnapshot(windowRaw);
    if (!windowSnapshot) {
      await delay(config.sampleMs);
      continue;
    }

    if (!marketMap.has(windowSnapshot.marketId)) {
      marketMap.set(windowSnapshot.marketId, {
        marketId: windowSnapshot.marketId,
        slug: windowSnapshot.slug,
        marketStartTs: windowSnapshot.marketStartTs,
        marketEndTs: windowSnapshot.marketEndTs,
        samplesInWindow: 0,
        readySamples: 0,
        gapAbsOver10: 0,
        gapAbsOver20: 0,
        avgGapAbs: null,
        maxGapAbs: null,
        avgSpread: null,
        avgImbalanceAbs: null,
        note: '',
      });
      seenMarketOrder.push(windowSnapshot.marketId);
      console.log(`[collector] Novo mercado detectado: ${windowSnapshot.marketId} (${windowSnapshot.slug})`);
    }

    const secondsRemaining = Math.max(0, Math.floor((windowSnapshot.marketEndTs - now) / 1000));
    const inTradeWindow =
      secondsRemaining <= config.startCountdownSec && secondsRemaining >= config.stopCountdownSec;

    const orderbookPayload = parseOrderbookPayload(bookRaw);
    const orderbookEntries =
      orderbookPayload && orderbookPayload.marketId === windowSnapshot.marketId
        ? orderbookPayload.entries
        : [];

    const tokenMovements: TokenMovement[] = [];
    for (const entry of orderbookEntries) {
      const spread = toFiniteNumber(entry.spread) ?? 0;
      const previous = previousByToken.get(entry.tokenId) ?? null;

      const movement: TokenMovement = {
        tokenId: entry.tokenId,
        midpoint: entry.midpoint,
        spread,
        imbalancePct: entry.imbalancePct,
        deltaMidpoint: previous ? entry.midpoint - previous.midpoint : null,
        deltaSpread: previous ? spread - previous.spread : null,
        deltaImbalancePct: previous ? entry.imbalancePct - previous.imbalancePct : null,
      };

      tokenMovements.push(movement);
      previousByToken.set(entry.tokenId, movement);
    }

    const spreadAvg = mean(tokenMovements.map((item) => item.spread));
    const imbalanceAvg = mean(tokenMovements.map((item) => item.imbalancePct));
    const bidDepthSum = orderbookEntries.reduce((acc, item) => acc + item.bidDepthTop5, 0);
    const askDepthSum = orderbookEntries.reduce((acc, item) => acc + item.askDepthTop5, 0);

    const deltaGap =
      windowSnapshot.deltaPolymarket !== null && windowSnapshot.deltaBinance !== null
        ? windowSnapshot.deltaBinance - windowSnapshot.deltaPolymarket
        : null;

    const deltaGapAbs = deltaGap !== null ? Math.abs(deltaGap) : null;

    const sample: SampleRow = {
      ts: now,
      iso: new Date(now).toISOString(),
      marketId: windowSnapshot.marketId,
      slug: windowSnapshot.slug,
      secondsRemaining,
      inTradeWindow,
      isWindowReady: windowSnapshot.isWindowReady,
      blockedReason: windowSnapshot.blockedReason,
      deltaPolymarket: windowSnapshot.deltaPolymarket,
      deltaBinance: windowSnapshot.deltaBinance,
      deltaGap,
      deltaGapAbs,
      orderbook: {
        spreadAvg,
        imbalanceAvg,
        bidDepthSum,
        askDepthSum,
        tokens: tokenMovements,
      },
    };

    if (inTradeWindow) {
      samples.push(sample);

      const summary = marketMap.get(windowSnapshot.marketId);
      if (summary) {
        summary.samplesInWindow += 1;
        if (windowSnapshot.isWindowReady) {
          summary.readySamples += 1;
        }
        if (deltaGapAbs !== null && deltaGapAbs >= 10) {
          summary.gapAbsOver10 += 1;
        }
        if (deltaGapAbs !== null && deltaGapAbs >= 20) {
          summary.gapAbsOver20 += 1;
        }
      }

      const gapText = deltaGapAbs !== null ? deltaGapAbs.toFixed(2) : '--';
      const spreadText = spreadAvg !== null ? spreadAvg.toFixed(4) : '--';
      console.log(
        `[sample] market=${windowSnapshot.marketId} t=${secondsRemaining}s ready=${windowSnapshot.isWindowReady} gapAbs=${gapText} spreadAvg=${spreadText}`,
      );
    }

    const completedMarkets = seenMarketOrder.filter((marketId) => {
      const summary = marketMap.get(marketId);
      return summary ? now > summary.marketEndTs : false;
    }).length;

    if (completedMarkets >= config.maxMarkets) {
      console.log(`[collector] Encerrando apos ${completedMarkets} mercados completos.`);
      break;
    }

    await delay(config.sampleMs);
  }

  await redis.quit();

  const persisted = await persistOutput();
  console.log(`[collector] Summary salvo em: ${persisted.summaryPath}`);
  console.log(`[collector] Raw salvo em: ${persisted.rawPath}`);
  console.log('[collector] Finalizado.');
}

void main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[collector] Falha fatal: ${message}`);
  process.exit(1);
});


