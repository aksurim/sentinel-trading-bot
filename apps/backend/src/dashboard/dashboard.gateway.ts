import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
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

const DASHBOARD_NAMESPACE = '/dashboard';
const HEARTBEAT_EVENT = 'heartbeat:status';
const BTC_PRICE_EVENT = 'btc:price';
const SIGNAL_NEW_EVENT = 'signal:new';
const SIGNAL_EXECUTED_EVENT = 'signal:executed';
const POSITION_UPDATE_EVENT = 'position:update';
const POSITION_EARLY_EXIT_EVENT = 'position:early_exit';
const BOT_LOG_EVENT = 'bot:log';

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
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private logInterval: NodeJS.Timeout | null = null;
  private tradeInterval: NodeJS.Timeout | null = null;
  private positionInterval: NodeJS.Timeout | null = null;
  private removePriceUpdateListener: (() => void) | null = null;
  private readonly seenTradeIds = new Set<string>();
  private readonly seenBotLogIds = new Set<string>();

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly prismaService: PrismaService,
    private readonly heartbeatService: HeartbeatService,
    private readonly binanceWsService: BinanceWsService,
  ) {}

  afterInit(): void {
    this.logger.log('DashboardGateway inicializado.');

    this.removePriceUpdateListener = this.binanceWsService.onPriceUpdate((event) => {
      this.emitBtcPrice(event);
    });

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
    }, 2000);
  }

  async handleConnection(@ConnectedSocket() client: Socket): Promise<void> {
    try {
      const token = this.extractToken(client);
      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = this.jwtService.verify<DashboardJwtPayload>(token, {
        secret: this.configService.get<string>('auth.jwtSecret') ?? '',
      });

      const accountId = this.extractAccountId(client);
      if (!accountId) {
        client.disconnect(true);
        return;
      }

      const account = await this.prismaService.account.findUnique({
        where: { id: accountId },
        select: { id: true, isActive: true },
      });

      if (!account || !account.isActive) {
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

  emitLatencyUpdate(payload: {
    lagCurrentMs: number;
    lagViable: boolean;
    executionBudgetMs: number;
    estimatedOraclePrice: number;
    oracleProbabilityUpdate: number;
    lagHistory: number[];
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
    const payload = {
      price: event.price,
      eventTime: event.eventTime,
      tradeTime: event.tradeTime,
      source: 'binance:trade',
    };

    this.server.emit(BTC_PRICE_EVENT, payload);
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



