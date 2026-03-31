import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import WebSocket from 'ws';

interface ChainlinkEnvelope {
  topic?: string;
  type?: string;
  payload?: {
    symbol?: string;
    timestamp?: number;
    value?: number;
    data?: unknown;
  };
  data?: unknown;
}

interface ChainlinkPoint {
  symbol: string;
  timestamp: number;
  value: number;
}

export type ChainlinkTickSource = 'chainlink:update' | 'chainlink:subscribe-backfill';

export interface BtcChainlinkTick {
  symbol: 'btc/usd';
  timestamp: number;
  value: number;
  source: ChainlinkTickSource;
}

const POLY_PRICE_WS_URL = 'wss://ws-live-data.polymarket.com';
const PRICE_SUBSCRIPTION = {
  action: 'subscribe',
  subscriptions: [
    {
      topic: 'crypto_prices_chainlink',
      type: '*',
      filters: '{"symbol":"btc/usd"}',
    },
  ],
};

@Injectable()
export class PolymarketPriceWsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PolymarketPriceWsService.name);
  private socket: WebSocket | null = null;
  private pingInterval: NodeJS.Timeout | null = null;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private running = false;
  private readonly listeners = new Set<(tick: BtcChainlinkTick) => void>();

  async onApplicationBootstrap(): Promise<void> {
    await this.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.stop();
  }

  onPriceTick(listener: (tick: BtcChainlinkTick) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async start(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    this.connect();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.clearPing();

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.close();
      this.socket = null;
    }
  }

  private connect(): void {
    if (!this.running) {
      return;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.terminate();
      this.socket = null;
    }

    this.socket = new WebSocket(POLY_PRICE_WS_URL);

    this.socket.on('open', () => {
      this.reconnectAttempts = 0;
      this.logger.log(`[PolyPriceWS] Conectado em ${POLY_PRICE_WS_URL}`);
      this.socket?.send(JSON.stringify(PRICE_SUBSCRIPTION));

      this.clearPing();
      this.pingInterval = setInterval(() => {
        if (this.socket?.readyState === WebSocket.OPEN) {
          this.socket.send('PING');
        }
      }, 5_000);
    });

    this.socket.on('message', (raw: WebSocket.RawData) => {
      this.handleMessage(raw);
    });

    this.socket.on('error', (error: Error) => {
      this.logger.warn(`[PolyPriceWS] Erro: ${error.message}`);
    });

    this.socket.on('close', () => {
      this.clearPing();
      this.logger.warn('[PolyPriceWS] Conexao encerrada.');
      this.scheduleReconnect();
    });
  }

  private clearPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private scheduleReconnect(): void {
    if (!this.running || this.reconnectTimeout) {
      return;
    }

    this.reconnectAttempts += 1;
    const delayMs = Math.min(30_000, 1_000 * 2 ** Math.min(this.reconnectAttempts, 5));

    this.logger.warn(`[PolyPriceWS] Reconectando em ${delayMs}ms (tentativa ${this.reconnectAttempts}).`);

    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      this.connect();
    }, delayMs);
  }

  private handleMessage(raw: WebSocket.RawData): void {
    const text = typeof raw === 'string' ? raw : raw.toString('utf8');

    let message: ChainlinkEnvelope;
    try {
      message = JSON.parse(text) as ChainlinkEnvelope;
    } catch {
      return;
    }

    if (message.topic !== 'crypto_prices_chainlink') {
      return;
    }

    const points = this.extractChainlinkPoints(message);
    if (points.length === 0) {
      return;
    }

    const source: ChainlinkTickSource =
      message.type === 'subscribe' ? 'chainlink:subscribe-backfill' : 'chainlink:update';

    for (const point of points) {
      const tick: BtcChainlinkTick = {
        symbol: 'btc/usd',
        timestamp: point.timestamp,
        value: point.value,
        source,
      };

      for (const listener of this.listeners) {
        listener(tick);
      }
    }
  }

  private extractChainlinkPoints(message: ChainlinkEnvelope): ChainlinkPoint[] {
    const points: ChainlinkPoint[] = [];
    const fallbackSymbol = (message.payload?.symbol ?? '').toLowerCase();

    const direct = this.tryReadPoint(message.payload, fallbackSymbol);
    if (direct) {
      points.push(direct);
    }

    const containers: unknown[] = [message.payload?.data, message.data];
    for (const container of containers) {
      if (!container) {
        continue;
      }

      if (Array.isArray(container)) {
        for (const row of container) {
          const parsed = this.tryReadPoint(row, fallbackSymbol);
          if (parsed) {
            points.push(parsed);
          }
        }
        continue;
      }

      const parsed = this.tryReadPoint(container, fallbackSymbol);
      if (parsed) {
        points.push(parsed);
      }
    }

    points.sort((left, right) => left.timestamp - right.timestamp);
    return points;
  }

  private tryReadPoint(candidate: unknown, fallbackSymbol: string): ChainlinkPoint | null {
    if (!candidate || typeof candidate !== 'object') {
      return null;
    }

    const row = candidate as Record<string, unknown>;
    const symbolRaw = typeof row.symbol === 'string' ? row.symbol.toLowerCase() : fallbackSymbol;
    const timestamp = typeof row.timestamp === 'number' ? row.timestamp : Number.NaN;
    const value = typeof row.value === 'number' ? row.value : Number.NaN;

    if (symbolRaw !== 'btc/usd' || !Number.isFinite(timestamp) || !Number.isFinite(value)) {
      return null;
    }

    return {
      symbol: symbolRaw,
      timestamp,
      value,
    };
  }
}

