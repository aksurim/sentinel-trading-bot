import {
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../database/prisma.service';
import { HeartbeatService } from '../executor/heartbeat.service';
import { BtcPriceUpdateEvent, BinanceWsService } from '../polymarket/binance-ws.service';
import { Btc5mWindowStateService } from '../polymarket/btc5m-window-state.service';
import { PolyStreamService } from '../polymarket/poly-stream.service';
import { PolymarketWsService } from '../polymarket/websocket.service';
import { RedisService } from '../redis/redis.service';

interface DashboardJwtPayload {
  sub?: string;
  username: string;
}

interface DashboardSocketData {
  accountId: string;
  userId: string;
  username: string;
}

interface SignalEventPayload {
  accountId: string;
  signal: unknown;
  timestamp: number;
}

interface SignalExecutedPayload {
  accountId: string;
  orderId: string;
  positionId: string;
  strategyId: string;
  status: string;
  signal: unknown;
  executedAt: string;
}

interface PositionUpdatePayload {
  accountId: string;
  positionId: string;
  marketId: string;
  tokenId: string;
  side: string;
  entryPrice: string;
  size: string;
  status: string;
  pnl: string | null;
  openedAt: string;
  closedAt: string | null;
}

interface PositionEarlyExitPayload {
  accountId: string;
  positionId: string;
  exitReason: 'STOP_GAIN' | 'STOP_LOSS' | 'BTC_REVERSAL';
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  updatedAt: number;
}

interface BotLogPayload {
  id: string;
  accountId: string | null;
  level: string;
  message: string;
  metadata: unknown;
  createdAt: string;
}

interface MarketOrderbookPayload {
  strategyId: string;
  marketKey: string;
  marketId: string;
  isActive: boolean;
  marketStartAt: string | null;
  marketEndAt: string | null;
  secondsRemaining: number;
  tokenId: string;
  outcomeSide: 'UP' | 'DOWN';
  bestBid: string;
  bestAsk: string;
  spread: string;
  midpoint: number;
  bidDepthTop5: number;
  askDepthTop5: number;
  imbalancePct: number;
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
  timestamp: number;
  source: 'polymarket:ws';
  wsHealth: 'LIVE' | 'STALE' | 'DEGRADED';
}

const DASHBOARD_NAMESPACE = '/dashboard';
const HEARTBEAT_EVENT = 'heartbeat:status';
const BTC_PRICE_EVENT = 'btc:price';
const SIGNAL_NEW_EVENT = 'signal:new';
const SIGNAL_EXECUTED_EVENT = 'signal:executed';
const POSITION_UPDATE_EVENT = 'position:update';
const POSITION_EARLY_EXIT_EVENT = 'position:early_exit';
const BOT_LOG_EVENT = 'bot:log';
const MARKET_ORDERBOOK_EVENT = 'market:orderbook';
const MARKET_ORDERBOOK_LIVE_KEY = 'btc5m:orderbook:live';
const POSITION_EARLY_EXIT_CHANNEL = 'position:early_exit';

@Injectable()
@WebSocketGateway({
  namespace: DASHBOARD_NAMESPACE,
  cors: {
    origin: ['http://localhost:3000', 'http://localhost:3001'],
    credentials: true,
  },
})
export class DashboardGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  private readonly logger = new Logger(DashboardGateway.name);
  private static readonly BTC_PRICE_DEDUP_WINDOW_MS = 1_000;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private logInterval: NodeJS.Timeout | null = null;
  private tradeInterval: NodeJS.Timeout | null = null;
  private positionInterval: NodeJS.Timeout | null = null;
  private latencyInterval: NodeJS.Timeout | null = null;
  private removePriceUpdateListener: (() => void) | null = null;
  private isSubscribedToEarlyExitChannel = false;
  private readonly seenTradeIds = new Set<string>();
  private readonly seenBotLogIds = new Set<string>();
  private lastBtcPriceFingerprint: string | null = null;
  private lastBtcPriceFingerprintAtMs = 0;

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly prismaService: PrismaService,
    private readonly heartbeatService: HeartbeatService,
    private readonly binanceWsService: BinanceWsService,
    private readonly btc5mWindowStateService: Btc5mWindowStateService,
    private readonly polyStreamService: PolyStreamService,
    private readonly polymarketWsService: PolymarketWsService,
    private readonly redisService: RedisService,
  ) {}

  afterInit(): void {
    this.logger.log('DashboardGateway inicializado.');

    this.removePriceUpdateListener = this.binanceWsService.onPriceUpdate((event) => {
      this.emitBtcPrice(event);
    });

    void this.subscribeToRedisChannels();

    this.heartbeatInterval = setInterval(() => {
      void this.broadcastHeartbeatStatus();
    }, 5000);

    this.logInterval = setInterval(() => {
      void this.broadcastNewBotLogs();
    }, 1500);

    this.tradeInterval = setInterval(() => {
      void this.broadcastTradeEvents();
    }, 1500);

    this.positionInterval = setInterval(() => {
      void this.broadcastPositionUpdates();
    }, 500);

    this.latencyInterval = setInterval(() => {
      void this.broadcastLatencyUpdate();
      this.broadcastMarketOrderbook();
    }, 2000);
  }

  async handleConnection(@ConnectedSocket() client: Socket): Promise<void> {
    try {
      const token = this.extractToken(client);
      if (!token) {
        this.logger.warn(`Conexao websocket recusada: token ausente (client=${client.id})`);
        client.disconnect(true);
        return;
      }

      const payload = this.jwtService.verify<DashboardJwtPayload>(token, {
        secret: this.configService.get<string>('auth.jwtSecret') ?? '',
      });

      const accountId = this.extractAccountId(client);
      if (!accountId) {
        this.logger.warn(`Conexao websocket recusada: accountId ausente (client=${client.id})`);
        client.disconnect(true);
        return;
      }

      const account = await this.prismaService.account.findUnique({
        where: { id: accountId },
        select: { id: true, isActive: true },
      });

      if (!account || !account.isActive) {
        this.logger.warn(
          `Conexao websocket recusada: conta invalida ou inativa (client=${client.id}, accountId=${accountId})`,
        );
        client.disconnect(true);
        return;
      }

      const socketData: DashboardSocketData = {
        accountId,
        userId: payload.sub ?? payload.username,
        username: payload.username,
      };

      client.data = socketData;
      const room = this.getAccountRoom(accountId);
      await client.join(room);

      this.logger.log(`Cliente conectado no dashboard socket: ${client.id} (accountId=${accountId})`);

      const status = this.heartbeatService.getHeartbeatStatus(accountId);
      if (status) {
        this.server.to(room).emit(HEARTBEAT_EVENT, status);
      }
    } catch (error) {
      this.logger.warn(
        `Conexao websocket recusada: ${error instanceof Error ? error.message : String(error)}`,
      );
      client.disconnect(true);
    }
  }

  handleDisconnect(@ConnectedSocket() client: Socket): void {
    this.logger.log(`Cliente desconectado do dashboard socket: ${client.id}`);
  }

  onModuleDestroy(): void {
    if (this.isSubscribedToEarlyExitChannel) {
      void this.redisService.unsubscribe(POSITION_EARLY_EXIT_CHANNEL);
      this.isSubscribedToEarlyExitChannel = false;
    }

    if (this.removePriceUpdateListener) {
      this.removePriceUpdateListener();
      this.removePriceUpdateListener = null;
    }

    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }

    if (this.logInterval) {
      clearInterval(this.logInterval);
      this.logInterval = null;
    }

    if (this.tradeInterval) {
      clearInterval(this.tradeInterval);
      this.tradeInterval = null;
    }

    if (this.positionInterval) {
      clearInterval(this.positionInterval);
      this.positionInterval = null;
    }

    if (this.latencyInterval) {
      clearInterval(this.latencyInterval);
      this.latencyInterval = null;
    }
  }

  emitSignalNew(payload: SignalEventPayload): void {
    const room = this.getAccountRoom(payload.accountId);
    this.server.to(room).emit(SIGNAL_NEW_EVENT, payload);
  }

  emitSignalExecuted(payload: SignalExecutedPayload): void {
    const room = this.getAccountRoom(payload.accountId);
    this.server.to(room).emit(SIGNAL_EXECUTED_EVENT, payload);
  }

  emitPositionUpdate(payload: PositionUpdatePayload): void {
    const room = this.getAccountRoom(payload.accountId);
    this.server.to(room).emit(POSITION_UPDATE_EVENT, payload);
  }

  emitPositionEarlyExit(payload: PositionEarlyExitPayload): void {
    const room = this.getAccountRoom(payload.accountId);
    this.server.to(room).emit(POSITION_EARLY_EXIT_EVENT, payload);
  }

  emitMarketOrderbook(payload: MarketOrderbookPayload): void {
    this.server.emit(MARKET_ORDERBOOK_EVENT, payload);
  }

  @SubscribeMessage('market:rollover:request')
  async handleMarketRolloverRequest(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { marketId?: string; marketKey?: string } | undefined,
  ): Promise<{ ok: true }> {
    const accountId = (client.data as Partial<DashboardSocketData> | undefined)?.accountId;
    const marketId = payload?.marketId ?? 'unknown';
    const marketKey = payload?.marketKey ?? 'unknown';

    await this.polyStreamService.forceSync(
      `socket_request account=${accountId ?? 'unknown'} marketKey=${marketKey} marketId=${marketId}`,
    );

    return { ok: true };
  }

  emitLatencyUpdate(payload: {
    lagCurrentMs: number;
    lagViable: boolean;
    executionBudgetMs: number;
    estimatedOraclePrice: number;
    oracleProbabilityUpdate: number;
    lagHistory: number[];
    binancePrice: number;
    bitstampPrice: number;
    coinbasePrice: number;
    timestamp: number;
  }): void {
    // Broadcast para todos os clientes conectados
    this.server.emit('latency:update', payload);
  }

  private async broadcastHeartbeatStatus(): Promise<void> {
    const statuses = this.heartbeatService.getAllHeartbeatStatuses();

    for (const status of statuses) {
      const room = this.getAccountRoom(status.accountId);
      this.server.to(room).emit(HEARTBEAT_EVENT, status);
    }
  }

  private emitBtcPrice(event: BtcPriceUpdateEvent): void {
    const fingerprint = `${event.eventTime}:${event.tradeTime}:${event.price}`;
    const nowMs = Date.now();

    if (
      this.lastBtcPriceFingerprint === fingerprint &&
      nowMs - this.lastBtcPriceFingerprintAtMs < DashboardGateway.BTC_PRICE_DEDUP_WINDOW_MS
    ) {
      return;
    }

    this.lastBtcPriceFingerprint = fingerprint;
    this.lastBtcPriceFingerprintAtMs = nowMs;

    const payload = {
      price: event.price,
      eventTime: event.eventTime,
      tradeTime: event.tradeTime,
      source: 'binance:trade',
    };

    this.server.emit(BTC_PRICE_EVENT, payload);
  }

  private async subscribeToRedisChannels(): Promise<void> {
    try {
      await this.redisService.subscribe(POSITION_EARLY_EXIT_CHANNEL, (message) => {
        try {
          const payload = JSON.parse(message) as PositionEarlyExitPayload;
          this.emitPositionEarlyExit(payload);
        } catch (error) {
          this.logger.warn(
            `Falha ao processar evento ${POSITION_EARLY_EXIT_CHANNEL}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      });

      this.isSubscribedToEarlyExitChannel = true;
      this.logger.log(`[DashboardGateway] Subscrito no canal Redis ${POSITION_EARLY_EXIT_CHANNEL}.`);
    } catch (error) {
      this.logger.error(
        `Falha ao subscrever canal ${POSITION_EARLY_EXIT_CHANNEL}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async broadcastLatencyUpdate(): Promise<void> {
    try {
      const [lagCurrentRaw, lagViableRaw, lagHistoryRaw, oracleRaw, oracleProbabilityRaw, binanceRaw] =
        await Promise.all([
          this.redisService.get('lag:current'),
          this.redisService.get('lag:viable'),
          this.redisService.get('lag:history'),
          this.redisService.get('oracle:estimated_price'),
          this.redisService.get('oracle:update_probability'),
          this.redisService.get('btc:price:live'),
        ]);

      const lagCurrentMs = this.parseNumberLike(lagCurrentRaw, 0);
      const lagViable = lagViableRaw === 'true';
      const lagHistory = this.parseLagHistory(lagHistoryRaw);

      const oracleData = this.parseJsonObject(oracleRaw);
      const oracleProbabilityData = this.parseJsonObject(oracleProbabilityRaw);
      const sourceMap = this.asRecord(oracleData?.sources);

      const estimatedOraclePrice = this.parseNumberLike(oracleData?.price, 0);
      const oracleProbabilityUpdate = this.parseNumberLike(oracleProbabilityData?.probability, 0);

      const sourceBinance = this.parseNumberLike(sourceMap?.binance, 0);
      const sourceBitstamp = this.parseNumberLike(sourceMap?.bitstamp, 0);
      const sourceCoinbase = this.parseNumberLike(sourceMap?.coinbase, 0);
      const liveBinance = this.parseNumberLike(binanceRaw, 0);

      const binancePrice = sourceBinance > 0 ? sourceBinance : liveBinance;

      this.emitLatencyUpdate({
        lagCurrentMs,
        lagViable,
        executionBudgetMs: Math.max(0, lagCurrentMs - 800),
        estimatedOraclePrice,
        oracleProbabilityUpdate,
        lagHistory,
        binancePrice,
        bitstampPrice: sourceBitstamp,
        coinbasePrice: sourceCoinbase,
        timestamp: Date.now(),
      });
    } catch (error) {
      this.logger.warn(
        `Falha ao emitir latency:update: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private broadcastMarketOrderbook(): void {
    const wsStatus = this.polymarketWsService.getStatus();
    const assetIds = wsStatus.subscribedAssetIds;
    const currentMarket = this.polyStreamService.getStatus();
    const windowSnapshot = this.btc5mWindowStateService.getSnapshot();
    const marketId = currentMarket.currentMarketId ?? 'unknown';
    const marketKey = 'btc-updown-5m';
    const strategyId = 'btc5min';
    const isActive = Boolean(currentMarket.currentMarketId);
    const marketStartAt = currentMarket.currentMarketStartAt;
    const marketEndAt = currentMarket.currentMarketEndAt;
    const marketEndMs = marketEndAt ? Date.parse(marketEndAt) : Number.NaN;
    const secondsRemaining = Number.isFinite(marketEndMs)
      ? Math.max(0, Math.floor((marketEndMs - Date.now()) / 1000))
      : 0;

    const emittedPayloads: MarketOrderbookPayload[] = [];

    for (const assetId of assetIds) {
      const outcomeSide = this.polyStreamService.resolveOutcomeSideByTokenId(assetId);
      if (!outcomeSide) {
        this.logger.debug(`[GW:orderbook] SKIP asset sem mapeamento semantico: ${assetId.slice(0, 10)}...`);
        continue;
      }

      const bestBidAskSnapshot = this.polymarketWsService.getBestBidAskSnapshot(assetId);
      const depthSnapshot = this.polymarketWsService.getOrderBookSnapshot(assetId);

      const fallbackBestBid = depthSnapshot?.bids?.[0]?.price;
      const fallbackBestAsk = depthSnapshot?.asks?.[0]?.price;

      const bestBidRaw = bestBidAskSnapshot?.bestBid ?? fallbackBestBid;
      const bestAskRaw = bestBidAskSnapshot?.bestAsk ?? fallbackBestAsk;

      if (!bestBidRaw || !bestAskRaw) {
        this.logger.debug(
          `[GW:orderbook] SKIP asset=${assetId.slice(0, 10)}... ` +
            `bba=${JSON.stringify(bestBidAskSnapshot)} depth=${depthSnapshot ? 'ok' : 'null'}`,
        );
        continue;
      }

      const spreadRaw =
        bestBidAskSnapshot?.spread ??
        String(this.parseNumberLike(bestAskRaw, 0) - this.parseNumberLike(bestBidRaw, 0));

      const sourceTimestamp =
        Math.max(bestBidAskSnapshot?.updatedAt ?? 0, depthSnapshot?.updatedAt ?? 0) || Date.now();

      const bestBid = this.parseNumberLike(bestBidRaw, Number.NaN);
      const bestAsk = this.parseNumberLike(bestAskRaw, Number.NaN);
      const midpoint =
        Number.isFinite(bestBid) && Number.isFinite(bestAsk)
          ? (bestBid + bestAsk) / 2
          : Number.NaN;

      const bidDepthTop5 = this.sumDepthTop5(depthSnapshot?.bids ?? []);
      const askDepthTop5 = this.sumDepthTop5(depthSnapshot?.asks ?? []);
      const imbalancePct = this.calculateImbalancePct(bidDepthTop5, askDepthTop5);

      const payload: MarketOrderbookPayload = {
        strategyId,
        marketKey,
        marketId,
        isActive,
        marketStartAt,
        marketEndAt,
        secondsRemaining,
        tokenId: assetId,
        outcomeSide,
        bestBid: bestBidRaw,
        bestAsk: bestAskRaw,
        spread: spreadRaw,
        midpoint: Number.isFinite(midpoint) ? midpoint : 0,
        bidDepthTop5,
        askDepthTop5,
        imbalancePct,
        currentPricePolymarket: windowSnapshot?.currentPricePolymarket ?? null,
        priceToBeatPolymarket: windowSnapshot?.priceToBeatPolymarket ?? null,
        deltaPolymarket: windowSnapshot?.deltaPolymarket ?? null,
        capturedAtPolymarket: windowSnapshot?.capturedAtPolymarket ?? null,
        currentPriceBinance: windowSnapshot?.currentPriceBinance ?? null,
        priceToBeatBinance: windowSnapshot?.priceToBeatBinance ?? null,
        deltaBinance: windowSnapshot?.deltaBinance ?? null,
        capturedAtBinance: windowSnapshot?.capturedAtBinance ?? null,
        isWindowReady: windowSnapshot?.isWindowReady ?? false,
        blockedReason: windowSnapshot?.blockedReason ?? null,
        timestamp: sourceTimestamp,
        source: 'polymarket:ws',
        wsHealth: wsStatus.health,
      };

      emittedPayloads.push(payload);
      this.emitMarketOrderbook(payload);
    }

    if (emittedPayloads.length > 0) {
      const serialized = JSON.stringify({
        marketId,
        marketKey,
        strategyId,
        timestamp: emittedPayloads[emittedPayloads.length - 1]?.timestamp ?? Date.now(),
        wsHealth: wsStatus.health,
        entries: emittedPayloads,
      });

      void this.redisService.set(MARKET_ORDERBOOK_LIVE_KEY, serialized, 15);
    }
  }

  private sumDepthTop5(levels: ReadonlyArray<{ size: string }>): number {
    return levels
      .slice(0, 5)
      .reduce((total, level) => total + this.parseNumberLike(level.size, 0), 0);
  }

  private calculateImbalancePct(bidDepthTop5: number, askDepthTop5: number): number {
    const denominator = bidDepthTop5 + askDepthTop5;
    if (!Number.isFinite(denominator) || denominator <= 0) {
      return 0;
    }

    return ((bidDepthTop5 - askDepthTop5) / denominator) * 100;
  }

  private parseJsonObject(value: string | null): Record<string, unknown> | null {
    if (!value) {
      return null;
    }

    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }

    return null;
  }

  private asRecord(value: unknown): Record<string, unknown> | null {
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }

    return null;
  }

  private parseNumberLike(value: unknown, fallback: number): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      try {
        const parsed = JSON.parse(value) as unknown;
        if (typeof parsed === 'number' && Number.isFinite(parsed)) {
          return parsed;
        }
      } catch {
        // segue para parse numerico direto
      }

      const numeric = Number(value);
      if (Number.isFinite(numeric)) {
        return numeric;
      }
    }

    return fallback;
  }

  private parseLagHistory(value: string | null): number[] {
    if (!value) {
      return [];
    }

    try {
      const parsed = JSON.parse(value) as unknown;
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .map((entry) => {
          if (typeof entry === 'number') {
            return entry;
          }

          if (entry && typeof entry === 'object' && 'lagMs' in entry) {
            return this.parseNumberLike((entry as { lagMs?: unknown }).lagMs, Number.NaN);
          }

          return Number.NaN;
        })
        .filter((entry) => Number.isFinite(entry))
        .slice(-20);
    } catch {
      return [];
    }
  }

  private async broadcastNewBotLogs(): Promise<void> {
    const logs = await this.prismaService.botLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    for (const log of logs.reverse()) {
      if (this.seenBotLogIds.has(log.id)) {
        continue;
      }

      this.seenBotLogIds.add(log.id);
      this.trimSeenSet(this.seenBotLogIds, 500);

      const payload: BotLogPayload = {
        id: log.id,
        accountId: log.accountId,
        level: log.level,
        message: log.message,
        metadata: log.metadata,
        createdAt: log.createdAt.toISOString(),
      };

      if (log.accountId) {
        this.server.to(this.getAccountRoom(log.accountId)).emit(BOT_LOG_EVENT, payload);
      } else {
        this.server.emit(BOT_LOG_EVENT, payload);
      }
    }
  }

  private async broadcastTradeEvents(): Promise<void> {
    const trades = await this.prismaService.trade.findMany({
      orderBy: { executedAt: 'desc' },
      take: 50,
    });

    for (const trade of trades.reverse()) {
      if (this.seenTradeIds.has(trade.id)) {
        continue;
      }

      this.seenTradeIds.add(trade.id);
      this.trimSeenSet(this.seenTradeIds, 500);

      this.emitSignalNew({
        accountId: trade.accountId,
        signal: trade.signal,
        timestamp: trade.executedAt.getTime(),
      });

      this.emitSignalExecuted({
        accountId: trade.accountId,
        orderId: trade.orderId,
        positionId: trade.positionId,
        strategyId: trade.strategyId,
        status: trade.status,
        signal: trade.signal,
        executedAt: trade.executedAt.toISOString(),
      });
    }
  }

  private async broadcastPositionUpdates(): Promise<void> {
    const positions = await this.prismaService.position.findMany({
      where: { status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      take: 200,
    });

    for (const position of positions) {
      this.emitPositionUpdate({
        accountId: position.accountId,
        positionId: position.id,
        marketId: position.marketId,
        tokenId: position.tokenId,
        side: position.side,
        entryPrice: position.entryPrice.toString(),
        size: position.size.toString(),
        status: position.status,
        pnl: position.pnl?.toString() ?? null,
        openedAt: position.openedAt.toISOString(),
        closedAt: position.closedAt ? position.closedAt.toISOString() : null,
      });
    }
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.length > 0) {
      return this.normalizeToken(authToken);
    }

    const headerAuth = client.handshake.headers.authorization;
    if (typeof headerAuth === 'string' && headerAuth.length > 0) {
      return this.normalizeToken(headerAuth);
    }

    return null;
  }

  private extractAccountId(client: Socket): string | null {
    const authAccountId = client.handshake.auth?.accountId;
    if (typeof authAccountId === 'string' && authAccountId.length > 0) {
      return authAccountId;
    }

    const queryAccountId = client.handshake.query.accountId;
    if (typeof queryAccountId === 'string' && queryAccountId.length > 0) {
      return queryAccountId;
    }

    return null;
  }

  private normalizeToken(token: string): string {
    if (token.startsWith('Bearer ')) {
      return token.slice('Bearer '.length).trim();
    }

    return token.trim();
  }

  private getAccountRoom(accountId: string): string {
    return `account:${accountId}`;
  }

  private trimSeenSet(target: Set<string>, maxSize: number): void {
    if (target.size <= maxSize) {
      return;
    }

    const overflow = target.size - maxSize;
    let removed = 0;

    for (const id of target) {
      target.delete(id);
      removed += 1;

      if (removed >= overflow) {
        break;
      }
    }
  }
}



