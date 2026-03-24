import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import WebSocket from 'ws';
import { RedisService } from '../redis/redis.service';

export type BinanceStreamName =
  | 'btcusdt@trade'
  | 'btcusdt@kline_1m'
  | 'btcusdt@bookTicker';

export interface BinanceTradeEvent {
  e: 'trade';
  E: number;
  s: 'BTCUSDT' | string;
  p: string;
  q: string;
  T: number;
  m: boolean;
}

export interface BinanceKlinePayload {
  t: number;
  T: number;
  s: 'BTCUSDT' | string;
  i: '1m' | string;
  o: string;
  c: string;
  h: string;
  l: string;
  v: string;
  n: number;
  x: boolean;
  q: string;
}

export interface BinanceKlineEvent {
  e: 'kline';
  E: number;
  s: 'BTCUSDT' | string;
  k: BinanceKlinePayload;
}

export interface BinanceBookTickerEvent {
  u: number;
  s: 'BTCUSDT' | string;
  b: string;
  B: string;
  a: string;
  A: string;
}

export type BinanceCombinedData =
  | BinanceTradeEvent
  | BinanceKlineEvent
  | BinanceBookTickerEvent;

export interface BinanceCombinedMessage {
  stream: BinanceStreamName | string;
  data: BinanceCombinedData;
}

export interface BinanceWsStatus {
  isRunning: boolean;
  connected: boolean;
  wsUrl: string;
}

export interface BtcPriceUpdateEvent {
  price: number;
  eventTime: number;
  tradeTime: number;
}

@Injectable()
export class BinanceWsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(BinanceWsService.name);
  private readonly wsUrl: string;
  private socket: WebSocket | null = null;
  private isRunning = false;
  private connected = false;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;

  private lastTrade: BinanceTradeEvent | null = null;
  private lastKline: BinanceKlineEvent | null = null;
  private lastBookTicker: BinanceBookTickerEvent | null = null;
  private klineBuffer: BinanceKlinePayload[] = [];

  private readonly priceUpdateListeners = new Set<(event: BtcPriceUpdateEvent) => void>();

  private static readonly RECONNECT_MAX_DELAY_MS = 30_000;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    this.wsUrl =
      this.configService.get<string>('binance.wsUrl') ??
      'wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker';
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.stop();
  }

  async start(): Promise<void> {
    this.isRunning = true;
    this.logger.log(`Iniciando BinanceWsService com URL: ${this.wsUrl}`);
    await this.connect();
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    this.connected = false;

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.close();
      this.socket = null;
    }

    this.logger.log('BinanceWsService parado');
  }

  getStatus(): BinanceWsStatus {
    return {
      isRunning: this.isRunning,
      connected: this.connected,
      wsUrl: this.wsUrl,
    };
  }

  getLastTrade(): BinanceTradeEvent | null {
    return this.lastTrade;
  }

  getLastKline(): BinanceKlineEvent | null {
    return this.lastKline;
  }

  getLastBookTicker(): BinanceBookTickerEvent | null {
    return this.lastBookTicker;
  }

  getKlineBuffer(): BinanceKlinePayload[] {
    return [...this.klineBuffer];
  }

  onPriceUpdate(listener: (event: BtcPriceUpdateEvent) => void): () => void {
    this.priceUpdateListeners.add(listener);

    return () => {
      this.priceUpdateListeners.delete(listener);
    };
  }

  handleCombinedMessage(rawMessage: string): void {
    const parsed = this.safeParse(rawMessage);
    if (!parsed || !this.isBinanceCombinedMessage(parsed)) {
      return;
    }

    const { stream, data } = parsed;

    if (stream === 'btcusdt@trade' && this.isBinanceTradeEvent(data)) {
      this.lastTrade = data;
      this.persistTradePrice(data);
      return;
    }

    if (stream === 'btcusdt@kline_1m' && this.isBinanceKlineEvent(data)) {
      this.lastKline = data;
      this.updateKlineBuffer(data.k);
      this.persistKlineData(data.k);
      return;
    }

    if (stream === 'btcusdt@bookTicker' && this.isBinanceBookTickerEvent(data)) {
      this.lastBookTicker = data;
      this.persistBidAsk(data);
    }
  }

  private async connect(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      const socket = new WebSocket(this.wsUrl);

      socket.on('open', () => {
        this.connected = true;
        this.reconnectAttempts = 0;
        this.logger.log('Conexão WebSocket Binance estabelecida');
      });

      socket.on('close', () => {
        this.connected = false;
        this.logger.warn('Conexão WebSocket Binance fechada');
        this.scheduleReconnect();
      });

      socket.on('error', (error: Error) => {
        this.connected = false;
        this.logger.error(`Erro WebSocket Binance: ${error.message}`);
        this.scheduleReconnect();
      });

      socket.on('message', (data: WebSocket.RawData) => {
        const message = data.toString();
        this.handleCombinedMessage(message);
      });

      this.socket = socket;

      // Aguardar abertura da conexão
      await new Promise<void>((resolve) => {
        socket.once('open', () => resolve());
        socket.once('error', () => resolve());
      });
    } catch (error) {
      this.logger.error(`Falha ao conectar: ${error instanceof Error ? error.message : String(error)}`);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (!this.isRunning) {
      return;
    }

    if (this.reconnectTimeout) {
      return;
    }

    const delay = Math.min(
      1000 * Math.pow(2, this.reconnectAttempts),
      BinanceWsService.RECONNECT_MAX_DELAY_MS,
    );

    this.reconnectAttempts += 1;
    this.logger.warn(`Reconectando Binance WS em ${delay}ms (tentativa ${this.reconnectAttempts})`);

    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      if (!this.isRunning) {
        return;
      }

      void this.connect();
    }, delay);
  }

  private persistTradePrice(trade: BinanceTradeEvent): void {
    const price = parseFloat(trade.p);
    if (isNaN(price)) {
      return;
    }

    // Armazenar preço atual com TTL de 5 segundos
    void this.redisService.set('btc:price:live', JSON.stringify(price), 5);
    this.emitPriceUpdate({
      price,
      eventTime: trade.E,
      tradeTime: trade.T,
    });
  }

  private emitPriceUpdate(event: BtcPriceUpdateEvent): void {
    for (const listener of this.priceUpdateListeners) {
      try {
        listener(event);
      } catch (error) {
        this.logger.warn(
          `Listener de btc:price:update falhou: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  private persistBidAsk(bookTicker: BinanceBookTickerEvent): void {
    const bid = parseFloat(bookTicker.b);
    const ask = parseFloat(bookTicker.a);

    if (isNaN(bid) || isNaN(ask)) {
      return;
    }

    void this.redisService.set('btc:bid:live', JSON.stringify(bid), 5);
    void this.redisService.set('btc:ask:live', JSON.stringify(ask), 5);
  }

  private updateKlineBuffer(kline: BinanceKlinePayload): void {
    // Manter os últimos 10 candles em memória
    const existingIndex = this.klineBuffer.findIndex((k) => k.t === kline.t);
    if (existingIndex >= 0) {
      this.klineBuffer[existingIndex] = kline;
    } else {
      this.klineBuffer.push(kline);
      if (this.klineBuffer.length > 10) {
        this.klineBuffer.shift();
      }
    }
  }

  private persistKlineData(kline: BinanceKlinePayload): void {
    // Armazenar buffer de candles com TTL de 120 segundos
    void this.redisService.set('btc:candles:1m', JSON.stringify(this.klineBuffer), 120);

    // Se candle fechou, calcular e armazenar indicadores técnicos
    if (kline.x === true) {
      this.calculateAndPersistIndicators();
    }
  }

  private calculateAndPersistIndicators(): void {
    if (this.klineBuffer.length < 3) {
      // Precisa de pelo menos 3 candles para EMA
      return;
    }

    try {
      const closes = this.klineBuffer.map((k) => parseFloat(k.c)).filter((c) => !isNaN(c));

      if (closes.length < 3) {
        return;
      }

      // Calcular RSI(7) simples — versão básica
      const rsi = this.calculateRsi(closes, 7);
      if (!isNaN(rsi)) {
        void this.redisService.set('btc:rsi:7', JSON.stringify(rsi), 90);
      }

      // Calcular EMA(3) e EMA(8)
      const ema3 = this.calculateEma(closes, 3);
      const ema8 = this.calculateEma(closes, 8);

      if (!isNaN(ema3)) {
        void this.redisService.set('btc:ema:3', JSON.stringify(ema3), 90);
      }

      if (!isNaN(ema8)) {
        void this.redisService.set('btc:ema:8', JSON.stringify(ema8), 90);
      }
    } catch (error) {
      this.logger.error(`Erro ao calcular indicadores: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private calculateRsi(closes: number[], period: number): number {
    if (closes.length < period + 1) {
      return NaN;
    }

    let gains = 0;
    let losses = 0;

    for (let i = closes.length - period; i < closes.length; i++) {
      const change = closes[i] - closes[i - 1];
      if (change > 0) {
        gains += change;
      } else {
        losses -= change;
      }
    }

    const avgGain = gains / period;
    const avgLoss = losses / period;

    if (avgLoss === 0) {
      return avgGain === 0 ? 50 : 100;
    }

    const rs = avgGain / avgLoss;
    return 100 - 100 / (1 + rs);
  }

  private calculateEma(closes: number[], period: number): number {
    if (closes.length < period) {
      return NaN;
    }

    const multiplier = 2 / (period + 1);
    let sma = closes.slice(0, period).reduce((sum, c) => sum + c, 0) / period;

    for (let i = period; i < closes.length; i++) {
      sma = closes[i] * multiplier + sma * (1 - multiplier);
    }

    return sma;
  }

  private safeParse(rawMessage: string): unknown {
    try {
      return JSON.parse(rawMessage);
    } catch {
      return null;
    }
  }

  private isBinanceCombinedMessage(value: unknown): value is BinanceCombinedMessage {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;
    return typeof record.stream === 'string' && record.data !== undefined;
  }

  private isBinanceTradeEvent(value: unknown): value is BinanceTradeEvent {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;

    return (
      record.e === 'trade' &&
      typeof record.E === 'number' &&
      typeof record.s === 'string' &&
      typeof record.p === 'string' &&
      typeof record.q === 'string' &&
      typeof record.T === 'number' &&
      typeof record.m === 'boolean'
    );
  }

  private isBinanceKlineEvent(value: unknown): value is BinanceKlineEvent {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;
    if (record.e !== 'kline' || typeof record.E !== 'number' || typeof record.s !== 'string') {
      return false;
    }

    return this.isBinanceKlinePayload(record.k);
  }

  private isBinanceKlinePayload(value: unknown): value is BinanceKlinePayload {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;

    return (
      typeof record.t === 'number' &&
      typeof record.T === 'number' &&
      typeof record.s === 'string' &&
      typeof record.i === 'string' &&
      typeof record.o === 'string' &&
      typeof record.c === 'string' &&
      typeof record.h === 'string' &&
      typeof record.l === 'string' &&
      typeof record.v === 'string' &&
      typeof record.n === 'number' &&
      typeof record.x === 'boolean' &&
      typeof record.q === 'string'
    );
  }

  private isBinanceBookTickerEvent(value: unknown): value is BinanceBookTickerEvent {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;

    return (
      typeof record.u === 'number' &&
      typeof record.s === 'string' &&
      typeof record.b === 'string' &&
      typeof record.B === 'string' &&
      typeof record.a === 'string' &&
      typeof record.A === 'string'
    );
  }
}

