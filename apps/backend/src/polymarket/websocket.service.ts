import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import WebSocket from 'ws';

export type PolymarketEventType =
  | 'book'
  | 'price_change'
  | 'last_trade_price'
  | 'market_resolved'
  | 'best_bid_ask';

export interface PolymarketSubscriptionPayload {
  type: 'market';
  assets_ids: string[];
  custom_feature_enabled: true;
  initial_dump: true;
  level: 2;
}

export interface PolymarketWsStatus {
  isRunning: boolean;
  connected: boolean;
  wsUrl: string;
  subscribedAssetIds: string[];
  health: 'LIVE' | 'STALE' | 'DEGRADED';
  staleAfterMs: number;
  lastMessageAt: number | null;
  lastMarketEventAt: number | null;
  lastPongAt: number | null;
  lastConnectAt: number | null;
  lastSubscriptionAt: number | null;
  subscriptionVersion: number;
}

interface WsBookLevel {
  price: string;
  size: string;
}

interface WsBookEvent {
  event_type: 'book';
  asset_id: string;
  market: string;
  bids: WsBookLevel[];
  asks: WsBookLevel[];
  timestamp: string;
}

interface LocalOrderBookSnapshot {
  assetId: string;
  market: string;
  bids: WsBookLevel[];
  asks: WsBookLevel[];
  timestamp: string;
  updatedAt: number;
}

interface WsPriceChangeEntry {
  asset_id: string;
  price: string;
  size: string;
  side: 'BUY' | 'SELL';
  best_bid: string;
  best_ask: string;
}

interface WsPriceChangeEvent {
  event_type: 'price_change';
  market: string;
  price_changes: WsPriceChangeEntry[];
  timestamp: string;
}

interface LocalPriceChangeSnapshot {
  assetId: string;
  market: string;
  price: string;
  size: string;
  side: 'BUY' | 'SELL';
  bestBid: string;
  bestAsk: string;
  timestamp: string;
  updatedAt: number;
}

interface WsLastTradePriceEntry {
  asset_id: string;
  fee_rate_bps: string;
  last_trade_price: string;
  side: 'BUY' | 'SELL';
  size: string;
}

interface WsLastTradePriceEvent {
  event_type: 'last_trade_price';
  market: string;
  last_trade_prices: WsLastTradePriceEntry[];
  timestamp: string;
}

interface LocalLastTradeSnapshot {
  assetId: string;
  market: string;
  feeRateBps: string;
  lastTradePrice: string;
  side: 'BUY' | 'SELL';
  size: string;
  timestamp: string;
  updatedAt: number;
}

interface WsBestBidAskEvent {
  event_type: 'best_bid_ask';
  asset_id: string;
  best_bid: string;
  best_ask: string;
  spread: string;
  timestamp: string;
}

interface LocalBestBidAskSnapshot {
  assetId: string;
  bestBid: string;
  bestAsk: string;
  spread: string;
  timestamp: string;
  updatedAt: number;
}

interface WsMarketResolvedEvent {
  event_type: 'market_resolved';
  market: string;
  winning_asset_id: string;
  winning_outcome: string;
  timestamp: string;
}

export interface MarketResolvedEvent {
  market: string;
  winningAssetId: string;
  winningOutcome: string;
  timestamp: string;
  updatedAt: number;
}

@Injectable()
export class PolymarketWsService {
  private readonly logger = new Logger(PolymarketWsService.name);
  private static readonly KEEPALIVE_INTERVAL_MS = 10_000;
  private static readonly PONG_TIMEOUT_MS = 10_000;
  private static readonly RECONNECT_MAX_DELAY_MS = 30_000;
  private static readonly MAX_ASSETS_PER_CONNECTION = 10;
  private static readonly DEFAULT_STALE_AFTER_MS = 12_000;
  private readonly wsUrl: string;
  private readonly wsStaleAfterMs: number;
  private socket: WebSocket | null = null;
  private pingInterval: NodeJS.Timeout | null = null;
  private pongTimeout: NodeJS.Timeout | null = null;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private isRunning = false;
  private connected = false;
  private waitingForPong = false;
  private lastPongAt: number | null = null;
  private lastMessageAt: number | null = null;
  private lastMarketEventAt: number | null = null;
  private lastConnectAt: number | null = null;
  private lastSubscriptionAt: number | null = null;
  private subscriptionVersion = 0;
  private subscribedAssetIds: string[] = [];
  private readonly orderBookByAssetId = new Map<string, LocalOrderBookSnapshot>();
  private readonly priceChangeByAssetId = new Map<string, LocalPriceChangeSnapshot>();
  private readonly lastTradeByAssetId = new Map<string, LocalLastTradeSnapshot>();
  private readonly bestBidAskByAssetId = new Map<string, LocalBestBidAskSnapshot>();
  private readonly marketResolvedListeners = new Set<(event: MarketResolvedEvent) => void>();
  private readonly marketResolvedById = new Map<string, MarketResolvedEvent>();
  private lastMarketResolvedEvent: MarketResolvedEvent | null = null;

  constructor(private readonly configService: ConfigService) {
    const configuredWsUrl = this.configService.get<string>('polymarket.wsUrl');
    this.wsUrl = this.normalizeWsUrl(configuredWsUrl);
    const configuredStaleAfter = this.configService.get<number>('polymarket.wsStaleAfterMs');
    this.wsStaleAfterMs = this.normalizeStaleAfterMs(configuredStaleAfter);
  }

  private normalizeWsUrl(rawUrl: string | undefined): string {
    const fallback = 'wss://ws-subscriptions-clob.polymarket.com/ws/market';

    if (!rawUrl || !rawUrl.trim()) {
      return fallback;
    }

    const normalized = rawUrl.trim().replace(/\/+$/, '');

    if (normalized.endsWith('/ws/market')) {
      return normalized;
    }

    if (normalized.endsWith('/ws')) {
      return `${normalized}/market`;
    }

    return `${normalized}/ws/market`;
  }

  async start(): Promise<void> {
    this.isRunning = true;

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    await this.connect();
    return;
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    this.connected = false;
    this.waitingForPong = false;
    this.lastPongAt = null;
    this.lastMessageAt = null;
    this.lastMarketEventAt = null;
    this.lastConnectAt = null;
    this.lastSubscriptionAt = null;
    this.subscribedAssetIds = [];
    this.clearKeepaliveTimers();
    this.clearReconnectTimer();

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.close();
      this.socket = null;
    }

    return;
  }

  async setSubscription(assetIds: readonly string[]): Promise<void> {
    const nextAssetIds = this.sanitizeAssetIds(assetIds);
    this.pruneStaleSnapshots(nextAssetIds);
    this.subscribedAssetIds = nextAssetIds;
    this.subscriptionVersion += 1;

    if (this.connected) {
      this.sendSubscriptionMessage();
    }

    return;
  }

  async restartWithSubscription(assetIds: readonly string[]): Promise<void> {
    const nextAssetIds = this.sanitizeAssetIds(assetIds);
    this.pruneStaleSnapshots(nextAssetIds);
    this.subscribedAssetIds = nextAssetIds;
    this.subscriptionVersion += 1;
    this.isRunning = true;

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.close();
      this.socket = null;
    }

    this.connected = false;
    this.waitingForPong = false;
    this.clearKeepaliveTimers();
    this.clearReconnectTimer();

    await this.connect();

    this.logger.log(
      `[WS] Reconexao forcada para ${nextAssetIds.length} asset(s): [${nextAssetIds.join(',')}]`,
    );
  }

  buildSubscriptionPayload(assetIds: readonly string[]): PolymarketSubscriptionPayload {
    const normalizedAssetIds = this.sanitizeAssetIds(assetIds);

    return {
      type: 'market',
      assets_ids: normalizedAssetIds,
      custom_feature_enabled: true,
      initial_dump: true,
      level: 2,
    };
  }

  getStatus(): PolymarketWsStatus {
    return {
      isRunning: this.isRunning,
      connected: this.connected,
      wsUrl: this.wsUrl,
      subscribedAssetIds: [...this.subscribedAssetIds],
      health: this.resolveHealthStatus(),
      staleAfterMs: this.wsStaleAfterMs,
      lastMessageAt: this.lastMessageAt,
      lastMarketEventAt: this.lastMarketEventAt,
      lastPongAt: this.lastPongAt,
      lastConnectAt: this.lastConnectAt,
      lastSubscriptionAt: this.lastSubscriptionAt,
      subscriptionVersion: this.subscriptionVersion,
    };
  }

  getOrderBookSnapshot(assetId: string): LocalOrderBookSnapshot | null {
    return this.orderBookByAssetId.get(assetId) ?? null;
  }

  getPriceChangeSnapshot(assetId: string): LocalPriceChangeSnapshot | null {
    return this.priceChangeByAssetId.get(assetId) ?? null;
  }

  getLastTradeSnapshot(assetId: string): LocalLastTradeSnapshot | null {
    return this.lastTradeByAssetId.get(assetId) ?? null;
  }

  getBestBidAskSnapshot(assetId: string): LocalBestBidAskSnapshot | null {
    return this.bestBidAskByAssetId.get(assetId) ?? null;
  }

  /**
   * Aguarda chegada de snapshot (book ou best_bid_ask) para um asset.
   * Usado no rollover para confirmar que o initial_dump chegou apos reconexao.
   */
  async waitForSnapshot(assetId: string, timeoutMs = 15_000): Promise<boolean> {
    const startedAt = Date.now();

    while (Date.now() - startedAt < timeoutMs) {
      const hasBestBidAsk = this.bestBidAskByAssetId.has(assetId);
      const hasOrderBook = this.orderBookByAssetId.has(assetId);

      if (hasBestBidAsk || hasOrderBook) {
        return true;
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 200));
    }

    return false;
  }

  getAllBestBidAskSnapshots(): LocalBestBidAskSnapshot[] {
    if (this.subscribedAssetIds.length === 0) {
      return [];
    }

    return this.subscribedAssetIds
      .map((assetId) => this.bestBidAskByAssetId.get(assetId))
      .filter((snapshot): snapshot is LocalBestBidAskSnapshot => Boolean(snapshot));
  }

  getLastMarketResolvedEvent(): MarketResolvedEvent | null {
    return this.lastMarketResolvedEvent;
  }

  getMarketResolvedEvent(marketId: string): MarketResolvedEvent | null {
    if (!marketId.trim()) {
      return null;
    }

    return this.marketResolvedById.get(marketId) ?? null;
  }

  isMarketResolved(marketId: string): boolean {
    return this.getMarketResolvedEvent(marketId) !== null;
  }

  onMarketResolved(listener: (event: MarketResolvedEvent) => void): () => void {
    this.marketResolvedListeners.add(listener);

    return () => {
      this.marketResolvedListeners.delete(listener);
    };
  }

  private async connect(): Promise<void> {
    const socket = new WebSocket(this.wsUrl);

    this.socket = socket;
    socket.on('open', () => {
      this.connected = true;
      this.reconnectAttempts = 0;
      this.lastConnectAt = Date.now();
      this.clearReconnectTimer();
      this.logger.log(`Conexao WS estabelecida com ${this.wsUrl}`);
      this.sendSubscriptionMessage();
      this.startKeepaliveLoop();
    });

    socket.on('close', () => {
      this.connected = false;
      this.waitingForPong = false;
      this.clearKeepaliveTimers();
      this.scheduleReconnect();
    });

    socket.on('error', (error: Error) => {
      this.connected = false;
      this.waitingForPong = false;
      this.clearKeepaliveTimers();
      this.logger.error(`Falha na conexao WS: ${error.message}`);
      this.scheduleReconnect();
    });

    socket.on('message', (data: WebSocket.RawData) => {
      const message = this.toMessageText(data);
      this.markIncomingMessageActivity();

      if (message === 'PONG') {
        this.handlePong();
        return;
      }

      this.handleIncomingMessage(message);
    });

    await new Promise<void>((resolve) => {
      socket.once('open', () => resolve());
      socket.once('error', () => resolve());
    });
  }

  private sendSubscriptionMessage(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }

    const payload = this.buildSubscriptionPayload(this.subscribedAssetIds);

    if (payload.assets_ids.length === 0) {
      this.logger.warn('Conexao WS ativa sem assets_ids para subscricao.');
      return;
    }

    this.socket.send(JSON.stringify(payload));
    this.lastSubscriptionAt = Date.now();
    this.logger.log(`Subscricao enviada para ${payload.assets_ids.length} asset(s).`);
  }

  private sanitizeAssetIds(assetIds: readonly string[]): string[] {
    const normalized = [...new Set(assetIds)]
      .map((assetId) => assetId.trim())
      .filter((assetId) => assetId.length > 0)
      .sort((left, right) => left.localeCompare(right));

    if (normalized.length > PolymarketWsService.MAX_ASSETS_PER_CONNECTION) {
      throw new Error(
        `Limite excedido: maximo de ${PolymarketWsService.MAX_ASSETS_PER_CONNECTION} instruments por conexao WS publica.`,
      );
    }

    return normalized;
  }

  private pruneStaleSnapshots(activeAssetIds: readonly string[]): void {
    const activeSet = new Set(activeAssetIds);

    for (const assetId of this.orderBookByAssetId.keys()) {
      if (!activeSet.has(assetId)) {
        this.orderBookByAssetId.delete(assetId);
      }
    }

    for (const assetId of this.priceChangeByAssetId.keys()) {
      if (!activeSet.has(assetId)) {
        this.priceChangeByAssetId.delete(assetId);
      }
    }

    for (const assetId of this.lastTradeByAssetId.keys()) {
      if (!activeSet.has(assetId)) {
        this.lastTradeByAssetId.delete(assetId);
      }
    }

    for (const assetId of this.bestBidAskByAssetId.keys()) {
      if (!activeSet.has(assetId)) {
        this.bestBidAskByAssetId.delete(assetId);
      }
    }
  }

  private startKeepaliveLoop(): void {
    this.clearKeepaliveTimers();

    this.pingInterval = setInterval(() => {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
        return;
      }

      if (this.waitingForPong) {
        this.logger.warn('PONG pendente do ciclo anterior; reenviando PING.');
      }

      this.waitingForPong = true;
      this.socket.send('PING');

      this.clearPongTimeout();
      this.pongTimeout = setTimeout(() => {
        if (this.waitingForPong) {
          this.logger.warn('Timeout aguardando PONG da Polymarket.');
          if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.terminate();
          }
        }
      }, PolymarketWsService.PONG_TIMEOUT_MS);
    }, PolymarketWsService.KEEPALIVE_INTERVAL_MS);
  }

  private handlePong(): void {
    this.waitingForPong = false;
    this.lastPongAt = Date.now();
    this.clearPongTimeout();
  }

  private clearKeepaliveTimers(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    this.clearPongTimeout();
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
      PolymarketWsService.RECONNECT_MAX_DELAY_MS,
    );

    this.reconnectAttempts += 1;
    this.logger.warn(`Reconectando WebSocket em ${delay}ms (tentativa ${this.reconnectAttempts}).`);

    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      if (!this.isRunning) {
        return;
      }

      void this.connect();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }

  private clearPongTimeout(): void {
    if (this.pongTimeout) {
      clearTimeout(this.pongTimeout);
      this.pongTimeout = null;
    }
  }

  private handleIncomingMessage(message: string): void {
    const parsed = this.safeParseJson(message);

    if (!parsed || typeof parsed !== 'object') {
      return;
    }

    if (this.isWsBookEvent(parsed)) {
      this.markMarketEventActivity();
      this.updateBookCache(parsed);
      return;
    }

    if (this.isWsPriceChangeEvent(parsed)) {
      this.markMarketEventActivity();
      this.applyPriceChanges(parsed);
      return;
    }

    if (this.isWsLastTradePriceEvent(parsed)) {
      this.markMarketEventActivity();
      this.updateLastTradeCache(parsed);
      return;
    }

    if (this.isWsMarketResolvedEvent(parsed)) {
      this.markMarketEventActivity();
      this.emitMarketResolved(parsed);
      return;
    }

    if (this.isWsBestBidAskEvent(parsed)) {
      this.markMarketEventActivity();
      this.updateBestBidAskCache(parsed);
    }
  }

  private updateBookCache(event: WsBookEvent): void {
    const snapshot: LocalOrderBookSnapshot = {
      assetId: event.asset_id,
      market: event.market,
      bids: event.bids,
      asks: event.asks,
      timestamp: event.timestamp,
      updatedAt: Date.now(),
    };

    this.orderBookByAssetId.set(event.asset_id, snapshot);
    this.logger.log(
      `[WS:book] asset=${event.asset_id} bids=${event.bids.length} asks=${event.asks.length} ts=${event.timestamp}`,
    );
  }

  private applyPriceChanges(event: WsPriceChangeEvent): void {
    for (const change of event.price_changes) {
      const snapshot: LocalPriceChangeSnapshot = {
        assetId: change.asset_id,
        market: event.market,
        price: change.price,
        size: change.size,
        side: change.side,
        bestBid: change.best_bid,
        bestAsk: change.best_ask,
        timestamp: event.timestamp,
        updatedAt: Date.now(),
      };

      this.priceChangeByAssetId.set(change.asset_id, snapshot);
      this.applyDeltaToOrderBook(snapshot);
    }
  }

  private applyDeltaToOrderBook(change: LocalPriceChangeSnapshot): void {
    const current = this.orderBookByAssetId.get(change.assetId);
    const baseSnapshot: LocalOrderBookSnapshot =
      current ?? {
        assetId: change.assetId,
        market: change.market,
        bids: [],
        asks: [],
        timestamp: change.timestamp,
        updatedAt: Date.now(),
      };

    const nextBids = [...baseSnapshot.bids];
    const nextAsks = [...baseSnapshot.asks];

    if (change.side === 'BUY') {
      this.upsertOrderBookLevel(nextBids, change.price, change.size, 'desc');
    } else {
      this.upsertOrderBookLevel(nextAsks, change.price, change.size, 'asc');
    }

    this.orderBookByAssetId.set(change.assetId, {
      assetId: baseSnapshot.assetId,
      market: baseSnapshot.market,
      bids: nextBids,
      asks: nextAsks,
      timestamp: change.timestamp,
      updatedAt: Date.now(),
    });
  }

  private upsertOrderBookLevel(
    levels: WsBookLevel[],
    price: string,
    size: string,
    direction: 'asc' | 'desc',
  ): void {
    const existingIndex = levels.findIndex((level) => level.price === price);

    if (size === '0') {
      if (existingIndex >= 0) {
        levels.splice(existingIndex, 1);
      }
      return;
    }

    const nextLevel: WsBookLevel = { price, size };

    if (existingIndex >= 0) {
      levels[existingIndex] = nextLevel;
    } else {
      levels.push(nextLevel);
    }

    levels.sort((left, right) => {
      const leftPrice = Number.parseFloat(left.price);
      const rightPrice = Number.parseFloat(right.price);
      const delta = leftPrice - rightPrice;
      return direction === 'asc' ? delta : -delta;
    });
  }

  private isWsBookEvent(value: object): value is WsBookEvent {
    const record = value as Record<string, unknown>;

    if (record.event_type !== 'book') {
      return false;
    }

    if (typeof record.asset_id !== 'string' || typeof record.market !== 'string') {
      return false;
    }

    if (!Array.isArray(record.bids) || !Array.isArray(record.asks)) {
      return false;
    }

    if (typeof record.timestamp !== 'string') {
      return false;
    }

    return this.areWsBookLevels(record.bids) && this.areWsBookLevels(record.asks);
  }

  private isWsPriceChangeEvent(value: object): value is WsPriceChangeEvent {
    const record = value as Record<string, unknown>;

    if (record.event_type !== 'price_change') {
      return false;
    }

    if (typeof record.market !== 'string' || typeof record.timestamp !== 'string') {
      return false;
    }

    if (!Array.isArray(record.price_changes)) {
      return false;
    }

    return record.price_changes.every((item) => this.isWsPriceChangeEntry(item));
  }

  private isWsPriceChangeEntry(value: unknown): value is WsPriceChangeEntry {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;

    return (
      typeof record.asset_id === 'string' &&
      typeof record.price === 'string' &&
      typeof record.size === 'string' &&
      (record.side === 'BUY' || record.side === 'SELL') &&
      typeof record.best_bid === 'string' &&
      typeof record.best_ask === 'string'
    );
  }

  private isWsLastTradePriceEvent(value: object): value is WsLastTradePriceEvent {
    const record = value as Record<string, unknown>;

    if (record.event_type !== 'last_trade_price') {
      return false;
    }

    if (typeof record.market !== 'string' || typeof record.timestamp !== 'string') {
      return false;
    }

    if (!Array.isArray(record.last_trade_prices)) {
      return false;
    }

    return record.last_trade_prices.every((item) => this.isWsLastTradePriceEntry(item));
  }

  private isWsLastTradePriceEntry(value: unknown): value is WsLastTradePriceEntry {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const record = value as Record<string, unknown>;

    return (
      typeof record.asset_id === 'string' &&
      typeof record.fee_rate_bps === 'string' &&
      typeof record.last_trade_price === 'string' &&
      (record.side === 'BUY' || record.side === 'SELL') &&
      typeof record.size === 'string'
    );
  }

  private updateLastTradeCache(event: WsLastTradePriceEvent): void {
    for (const trade of event.last_trade_prices) {
      this.lastTradeByAssetId.set(trade.asset_id, {
        assetId: trade.asset_id,
        market: event.market,
        feeRateBps: trade.fee_rate_bps,
        lastTradePrice: trade.last_trade_price,
        side: trade.side,
        size: trade.size,
        timestamp: event.timestamp,
        updatedAt: Date.now(),
      });
    }
  }

  private isWsMarketResolvedEvent(value: object): value is WsMarketResolvedEvent {
    const record = value as Record<string, unknown>;

    return (
      record.event_type === 'market_resolved' &&
      typeof record.market === 'string' &&
      typeof record.winning_asset_id === 'string' &&
      typeof record.winning_outcome === 'string' &&
      typeof record.timestamp === 'string'
    );
  }

  private emitMarketResolved(event: WsMarketResolvedEvent): void {
    const resolved: MarketResolvedEvent = {
      market: event.market,
      winningAssetId: event.winning_asset_id,
      winningOutcome: event.winning_outcome,
      timestamp: event.timestamp,
      updatedAt: Date.now(),
    };

    this.lastMarketResolvedEvent = resolved;
    this.marketResolvedById.set(resolved.market, resolved);

    for (const listener of this.marketResolvedListeners) {
      listener(resolved);
    }
  }

  private markIncomingMessageActivity(): void {
    this.lastMessageAt = Date.now();
  }

  private markMarketEventActivity(): void {
    this.lastMarketEventAt = Date.now();
  }

  private resolveHealthStatus(): 'LIVE' | 'STALE' | 'DEGRADED' {
    if (!this.connected) {
      return 'DEGRADED';
    }

    if (!this.lastMarketEventAt) {
      return 'STALE';
    }

    return Date.now() - this.lastMarketEventAt > this.wsStaleAfterMs ? 'STALE' : 'LIVE';
  }

  private normalizeStaleAfterMs(value: number | undefined): number {
    if (!Number.isFinite(value) || value === undefined || value < 2000) {
      return PolymarketWsService.DEFAULT_STALE_AFTER_MS;
    }

    return Math.floor(value);
  }

  private isWsBestBidAskEvent(value: object): value is WsBestBidAskEvent {
    const record = value as Record<string, unknown>;

    return (
      record.event_type === 'best_bid_ask' &&
      typeof record.asset_id === 'string' &&
      typeof record.best_bid === 'string' &&
      typeof record.best_ask === 'string' &&
      typeof record.spread === 'string' &&
      typeof record.timestamp === 'string'
    );
  }

  private updateBestBidAskCache(event: WsBestBidAskEvent): void {
    this.bestBidAskByAssetId.set(event.asset_id, {
      assetId: event.asset_id,
      bestBid: event.best_bid,
      bestAsk: event.best_ask,
      spread: event.spread,
      timestamp: event.timestamp,
      updatedAt: Date.now(),
    });

    this.logger.debug(
      `[WS:bba] asset=${event.asset_id} bid=${event.best_bid} ask=${event.best_ask}`,
    );
  }

  private areWsBookLevels(levels: unknown[]): levels is WsBookLevel[] {
    return levels.every((level) => {
      if (!level || typeof level !== 'object') {
        return false;
      }

      const record = level as Record<string, unknown>;
      return typeof record.price === 'string' && typeof record.size === 'string';
    });
  }

  private safeParseJson(message: string): unknown {
    try {
      return JSON.parse(message);
    } catch {
      return null;
    }
  }

  private toMessageText(data: WebSocket.RawData): string {
    if (typeof data === 'string') {
      return data;
    }

    if (Buffer.isBuffer(data)) {
      return data.toString('utf8');
    }

    if (Array.isArray(data)) {
      return Buffer.concat(data).toString('utf8');
    }

    return Buffer.from(data).toString('utf8');
  }
}

