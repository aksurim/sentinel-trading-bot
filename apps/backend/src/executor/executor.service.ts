import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrderType } from '@polymarket/clob-client';
import { Prisma } from '@prisma/client';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import { PrismaService } from '../database/prisma.service';
import { ClobService } from '../polymarket/clob.service';
import { PolymarketWsService } from '../polymarket/websocket.service';
import { SignalBusService } from '../strategies/signal-bus.service';
import { RiskService } from './risk.service';

/**
 * Interface mínima de TradingSignal
 */
interface TradingSignal {
  id: string;
  strategyId: string;
  accountId: string;
  marketId: string;
  tokenId: string;
  side: 'BUY_YES' | 'BUY_NO';
  direction?: 'BUY_YES' | 'BUY_NO' | 'UP' | 'DOWN' | 'SKIP';
  confidence?: number;
  suggestedSize?: number;
  suggestedPrice?: number;
  orderType?: 'FOK' | 'GTC' | 'FAK';
  metadata?: Record<string, unknown>;
  expiresAt: number;
  createdAt?: number;
  [key: string]: unknown;
}

type ExecutorOperationMode = 'SIMULADO' | 'REAL';

/**
 * ExecutorService - Executa sinais de trading
 *
 * Fluxo:
 * 1. Subscreve no SignalBus para todas as contas
 * 2. Recebe TradingSignal
 * 3. Valida com RiskService
 * 4. Se aprovado → cria ordem via ClobService
 * 5. Registra Trade + Position no banco
 * 6. Emite eventos Socket.io (accepted/rejected/executed)
 *
 * Responsabilidades:
 * - Executar sinais aprovados (FOK orders)
 * - Registrar no banco (Trade, Position)
 * - Emitir eventos em tempo real (Socket.io)
 * - Log estruturado de todas as operações
 */
@Injectable()
export class ExecutorService implements OnModuleInit, OnModuleDestroy {
  private static readonly USDC_BASE_UNITS = 1_000_000;

  private readonly logger = new Logger('ExecutorService');
  private unsubscribeBroadcast: (() => void) | null = null;
  private dryRunMode = false;
  private readonly realModeUnlocked: boolean;
  private readonly modeSwitchEnabled: boolean;
  private readonly orderMinIntervalMs: number;
  private readonly retry425DelayMs: number;
  private readonly retry429BaseDelayMs: number;
  private readonly retry503DelayMs: number;
  private readonly retry429MaxAttempts: number;
  private readonly retry503MaxAttempts: number;
  private lastOrderAttemptAtMs = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
    private readonly clobService: ClobService,
    private readonly polymarketWsService: PolymarketWsService,
    private readonly signalBusService: SignalBusService,
    private readonly riskService: RiskService,
    private readonly dashboardGateway: DashboardGateway,
  ) {
    this.dryRunMode = this.configService.get<boolean>('executor.dryRun', false);
    this.realModeUnlocked = this.configService.get<boolean>('executor.realModeUnlocked', false);
    this.modeSwitchEnabled = this.configService.get<boolean>('executor.modeSwitchEnabled', true);
    this.orderMinIntervalMs = this.configService.get<number>('executor.orderMinIntervalMs', 100);
    this.retry425DelayMs = this.configService.get<number>('executor.retry425DelayMs', 2000);
    this.retry429BaseDelayMs = this.configService.get<number>('executor.retry429BaseDelayMs', 1000);
    this.retry503DelayMs = this.configService.get<number>('executor.retry503DelayMs', 5000);
    this.retry429MaxAttempts = this.configService.get<number>('executor.retry429MaxAttempts', 3);
    this.retry503MaxAttempts = this.configService.get<number>('executor.retry503MaxAttempts', 3);
  }

  onModuleInit() {
    this.logger.log(`ExecutorService inicializado (DRY_RUN=${this.dryRunMode})`);

    // Subscrever ao broadcast do SignalBus para TODOS os sinais
    this.unsubscribeBroadcast = this.signalBusService.subscribeBroadcast((signal: TradingSignal) => {
      this.handleSignal(signal).catch((error: unknown) => {
        this.logger.error(
          `Erro ao processar sinal ${signal.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    });
  }

  getOperationMode(): {
    mode: ExecutorOperationMode;
    dryRun: boolean;
    realModeUnlocked: boolean;
    modeSwitchEnabled: boolean;
  } {
    return {
      mode: this.dryRunMode ? 'SIMULADO' : 'REAL',
      dryRun: this.dryRunMode,
      realModeUnlocked: this.realModeUnlocked,
      modeSwitchEnabled: this.modeSwitchEnabled,
    };
  }

  setOperationMode(mode: ExecutorOperationMode): {
    success: boolean;
    message: string;
    mode: ExecutorOperationMode;
    dryRun: boolean;
    realModeUnlocked: boolean;
    modeSwitchEnabled: boolean;
  } {
    if (!this.modeSwitchEnabled) {
      const current = this.getOperationMode();
      return {
        success: false,
        message: 'Troca de modo desabilitada no ambiente atual.',
        ...current,
      };
    }

    if (mode === 'REAL' && !this.realModeUnlocked) {
      const current = this.getOperationMode();
      return {
        success: false,
        message: 'Modo REAL bloqueado por governanca. Conclua os gates pre-operacao real.',
        ...current,
      };
    }

    this.dryRunMode = mode !== 'REAL';
    const next = this.getOperationMode();
    this.logger.warn(`[MODE_SWITCH] modo operacional alterado para ${next.mode} (DRY_RUN=${next.dryRun}).`);

    return {
      success: true,
      message: `Modo operacional alterado para ${next.mode}.`,
      ...next,
    };
  }

  onModuleDestroy() {
    if (this.unsubscribeBroadcast) {
      this.unsubscribeBroadcast();
      this.logger.log('ExecutorService desinstalado');
    }
  }

  /**
   * Processar sinal recebido do SignalBus
   */
  private async handleSignal(signal: TradingSignal): Promise<void> {
    this.logger.debug(
      `[${signal.accountId}] Processando sinal: ${signal.strategyId} | Mercado: ${signal.marketId}`,
    );

    // PASSO 1: Validar sinal
    const validation = await this.riskService.validate(signal);

    if (!validation.approved) {
      // Sinal rejeitado
      await this.handleRejectedSignal(signal, validation.reason ?? 'Sinal rejeitado sem motivo.');
      return;
    }

    // PASSO 2: Sinal aprovado - executar ordem
    await this.executeSignal(signal);
  }

  /**
   * Rejeitar sinal e emitir evento
   */
  private async handleRejectedSignal(signal: TradingSignal, reason: string): Promise<void> {
    this.logger.warn(`[${signal.accountId}] Sinal REJEITADO: ${reason}`);

    // Registrar em BotLog
    await this.prismaService.botLog.create({
      data: {
        accountId: signal.accountId,
        level: 'WARN',
        message: 'Sinal rejeitado pelo RiskService',
        metadata: {
          signalId: signal.id,
          strategyId: signal.strategyId,
          marketId: signal.marketId,
          reason,
        },
      },
    });

    // Emitir evento Socket.io
    this.dashboardGateway.emitSignalNew({
      accountId: signal.accountId,
      signal: { ...signal, rejected: true, reason },
      timestamp: Date.now(),
    });
  }

  /**
   * Executar sinal aprovado (criar ordem)
   */
  private async executeSignal(signal: TradingSignal): Promise<void> {
    const suggestedSize = this.resolveSuggestedSize(signal);
    const suggestedPrice = await this.resolveSuggestedPrice(signal);
    const feeRateBps = await this.clobService.getFeeRate(signal.tokenId);
    const orderbookSnapshot = this.getOrderbookSnapshot(signal.tokenId);

    try {
      // DRY_RUN mode: apenas log, sem executar ordem real
      if (this.dryRunMode) {
        await this.logDryRunDecision(signal, {
          suggestedPrice,
          suggestedSize,
          feeRateBps,
          orderbookSnapshot,
        });

        // Ainda assim emitir evento (para UI não ficar em silêncio)
        this.dashboardGateway.emitSignalNew({
          accountId: signal.accountId,
          signal: {
            ...signal,
            dryRun: true,
            midpointAtDecision: suggestedPrice,
            feeRateBps,
            priceSource: 'polymarket:midpoint',
          },
          timestamp: Date.now(),
        });

        return;
      }

      // MODO REAL: Criar ordem via ClobService
      this.logger.log(
        `[${signal.accountId}] Executando ordem @${suggestedPrice.toFixed(4)} ` +
          `(${signal.side} ${signal.tokenId}) size=$${suggestedSize.toFixed(2)} source=polymarket:midpoint`,
      );

      await this.enforceOrderInterval();

      // Usar ClobService que já gerencia o cliente CLOB
      const orderResult = await this.placeOrderWithRetries(signal, suggestedPrice, suggestedSize);

      // Verificar se ordem foi criada
      if (!orderResult || !orderResult.orderId) {
        await this.handleOrderError(signal, 'NO_ORDER_RESPONSE');
        return;
      }

      const now = Date.now();
      const entryLagMs = this.calculateEntryLagMs(signal.createdAt, now);
      const positionSide = signal.side;
      const tradeSignal = signal as unknown as Prisma.InputJsonValue;

      const result = await this.prismaService.$transaction(async (tx) => {
        const position = await tx.position.create({
          data: {
            accountId: signal.accountId,
            marketId: signal.marketId,
            tokenId: signal.tokenId,
            side: positionSide,
            entryPrice: new Prisma.Decimal(suggestedPrice.toString()),
            size: new Prisma.Decimal(suggestedSize.toString()),
            status: 'OPEN',
            entryLagMs,
          },
        });

        const trade = await tx.trade.create({
          data: {
            accountId: signal.accountId,
            positionId: position.id,
            orderId: orderResult.orderId,
            strategyId: signal.strategyId,
            signal: tradeSignal,
            entryPrice: new Prisma.Decimal(suggestedPrice.toString()),
            size: new Prisma.Decimal(suggestedSize.toString()),
            fee: new Prisma.Decimal(feeRateBps.toString()),
            status: 'EXECUTED',
          },
        });

        return { position, trade };
      });

      // Registrar em BotLog
      await this.prismaService.botLog.create({
        data: {
          accountId: signal.accountId,
          level: 'INFO',
          message: 'Ordem executada com sucesso',
          metadata: {
            signalId: signal.id,
            tradeId: result.trade.id,
            positionId: result.position.id,
            orderId: orderResult.orderId,
            midpointAtDecision: suggestedPrice,
            priceSource: 'polymarket:midpoint',
            feeRateBps,
            entryLagMs,
            orderbookSnapshot,
          },
        },
      });

      // Emitir evento Socket.io
      this.dashboardGateway.emitSignalExecuted({
        accountId: signal.accountId,
        orderId: orderResult.orderId,
        positionId: result.position.id,
        strategyId: signal.strategyId,
        status: 'EXECUTED',
        signal,
        executedAt: new Date(now).toISOString(),
      });

      this.logger.log(
        `✅ [${signal.accountId}] Ordem executada: ${orderResult.orderId} | Position: ${result.position.id}`,
      );
    } catch (error: unknown) {
      await this.handleOrderError(signal, error instanceof Error ? error.message : String(error));
    }
  }

  private async logDryRunDecision(
    signal: TradingSignal,
    context: {
      suggestedPrice: number;
      suggestedSize: number;
      feeRateBps: number;
      orderbookSnapshot: Record<string, string> | null;
    },
  ): Promise<void> {
    const shares = context.suggestedPrice > 0 ? context.suggestedSize / context.suggestedPrice : 0;
    const entryPrice = context.suggestedPrice;
    const exitPrice = null;
    const stakeUsdc = context.suggestedSize;
    const feeEstimatedPct = (context.feeRateBps / 10_000) * 100;
    const expectedGrossPnlPct =
      context.suggestedPrice > 0
        ? ((1 - context.suggestedPrice) / context.suggestedPrice) * 100
        : 0;
    const expectedNetPnlPct = expectedGrossPnlPct - feeEstimatedPct;

    this.logger.log(
      `[DRY_RUN] ${signal.accountId} | ${signal.strategyId} | ${signal.side} ${signal.tokenId} | ` +
        `price=${context.suggestedPrice.toFixed(4)} source=polymarket:midpoint size=$${context.suggestedSize.toFixed(2)}`,
    );

    await this.prismaService.botLog.create({
      data: {
        accountId: signal.accountId,
        level: 'TRADE',
        message: `[DRY_RUN] Sinal ${signal.id} simulado sem envio de ordem`,
        metadata: {
          signalId: signal.id,
          decisionTraceId: signal.id,
          strategyId: signal.strategyId,
          marketId: signal.marketId,
          tokenId: signal.tokenId,
          direction: signal.direction ?? signal.side,
          confidence: signal.confidence ?? null,
          priceSource: 'polymarket:midpoint',
          midpointAtDecision: context.suggestedPrice,
          entryPrice,
          exitPrice,
          stakeUsdc,
          shares,
          grossPnlUsdc: null,
          feesUsdc: null,
          netPnlUsdc: null,
          feeRateBps: context.feeRateBps,
          feeEstimatedPct,
          expectedNetPnlPct,
          orderbookSnapshot: context.orderbookSnapshot,
          isDryRun: true,
          timestamp: Date.now(),
        },
      },
    });
  }

  /**
   * Tratar erro na execução da ordem
   */
  private async handleOrderError(signal: TradingSignal, errorMessage: string): Promise<void> {
    this.logger.error(`[${signal.accountId}] Erro ao executar ordem: ${errorMessage}`);

    await this.prismaService.botLog.create({
      data: {
        accountId: signal.accountId,
        level: 'ERROR',
        message: 'Falha ao executar ordem',
        metadata: {
          signalId: signal.id,
          error: errorMessage,
        },
      },
    });

    this.dashboardGateway.emitSignalNew({
      accountId: signal.accountId,
      signal: { ...signal, error: errorMessage, failed: true },
      timestamp: Date.now(),
    });
  }

  private resolveSuggestedSize(signal: TradingSignal): number {
    if (typeof signal.suggestedSize === 'number' && Number.isFinite(signal.suggestedSize) && signal.suggestedSize > 0) {
      return signal.suggestedSize;
    }

    return 1;
  }

  private async resolveSuggestedPrice(signal: TradingSignal): Promise<number> {
    if (typeof signal.suggestedPrice === 'number' && Number.isFinite(signal.suggestedPrice)) {
      return this.clampPrice(signal.suggestedPrice);
    }

    const midpoint = await this.clobService.getMidpoint(signal.tokenId);
    return this.clampPrice(midpoint);
  }

  private clampPrice(value: number): number {
    if (!Number.isFinite(value)) {
      return 0.5;
    }

    if (value < 0.01) {
      return 0.01;
    }

    if (value > 0.99) {
      return 0.99;
    }

    return value;
  }

  private toBaseUnitsString(amountUsdc: number): string {
    const scaled = Math.round(amountUsdc * ExecutorService.USDC_BASE_UNITS);
    if (!Number.isFinite(scaled) || scaled <= 0) {
      throw new Error('amount invalido para conversao em base units.');
    }

    return String(scaled);
  }

  private calculateEntryLagMs(createdAt: unknown, nowMs: number): number {
    if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) {
      return 0;
    }

    const lag = Math.floor(nowMs - createdAt);
    return lag > 0 ? lag : 0;
  }

  private resolveOrderType(signal: TradingSignal): OrderType {
    // Contrato operacional R.1: entradas BTC5min sempre FOK.
    if (signal.strategyId === 'btc5min') {
      if (signal.orderType && signal.orderType !== 'FOK') {
        this.logger.warn(
          `[R1] orderType ${signal.orderType} ignorado para btc5min; aplicando FOK obrigatorio.`,
        );
      }
      return OrderType.FOK;
    }

    const orderType = signal.orderType;
    if (orderType === 'GTC') {
      return OrderType.GTC;
    }

    if (orderType === 'FAK') {
      return OrderType.FAK;
    }

    return OrderType.FOK;
  }

  private getOrderbookSnapshot(tokenId: string): Record<string, string> | null {
    const snapshot = this.polymarketWsService.getBestBidAskSnapshot(tokenId);
    if (!snapshot) {
      return null;
    }

    return {
      bestBid: snapshot.bestBid,
      bestAsk: snapshot.bestAsk,
      spread: snapshot.spread,
      timestamp: snapshot.timestamp,
      source: 'polymarket:ws',
    };
  }

  private async placeOrderWithRetries(
    signal: TradingSignal,
    suggestedPrice: number,
    suggestedSize: number,
  ) {
    let attempt429 = 0;
    let attempt503 = 0;

    while (true) {
      this.lastOrderAttemptAtMs = Date.now();

      try {
        return await this.clobService.placeOrder(signal.accountId, {
          tokenId: signal.tokenId,
          side: 'BUY',
          price: suggestedPrice,
          amount: suggestedSize,
          requiredAmount: this.toBaseUnitsString(suggestedSize),
          orderType: this.resolveOrderType(signal),
        });
      } catch (error: unknown) {
        const errorMessage = this.getErrorMessage(error);

        if (this.isError425(errorMessage)) {
          this.logger.warn(
            `[RETRY_425] ${signal.accountId} aguardando ${this.retry425DelayMs}ms antes de nova tentativa.`,
          );
          await this.sleep(this.retry425DelayMs);
          continue;
        }

        if (this.isError429(errorMessage)) {
          attempt429 += 1;
          if (attempt429 > this.retry429MaxAttempts) {
            throw new Error(
              `Rate limit persistente apos ${this.retry429MaxAttempts} tentativas (429): ${errorMessage}`,
            );
          }

          const delayMs = this.calculate429DelayMs(attempt429);
          this.logger.warn(
            `[RETRY_429] ${signal.accountId} tentativa ${attempt429}/${this.retry429MaxAttempts}; aguardando ${delayMs}ms.`,
          );
          await this.sleep(delayMs);
          continue;
        }

        if (this.isError503(errorMessage)) {
          attempt503 += 1;
          if (attempt503 > this.retry503MaxAttempts) {
            throw new Error(
              `Servico indisponivel apos ${this.retry503MaxAttempts} tentativas (503): ${errorMessage}`,
            );
          }

          this.logger.error(
            `[RETRY_503] ${signal.accountId} tentativa ${attempt503}/${this.retry503MaxAttempts}; aguardando ${this.retry503DelayMs}ms.`,
          );
          await this.sleep(this.retry503DelayMs);
          continue;
        }

        throw error;
      }
    }
  }

  private async enforceOrderInterval(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastOrderAttemptAtMs;
    const waitMs = this.orderMinIntervalMs - elapsed;

    if (waitMs > 0) {
      await this.sleep(waitMs);
    }
  }

  private isError425(errorMessage: string): boolean {
    const normalized = errorMessage.toUpperCase();
    return normalized.includes(' 425') || normalized.includes('HTTP 425') || normalized.includes('TOO EARLY');
  }

  private isError429(errorMessage: string): boolean {
    const normalized = errorMessage.toUpperCase();
    return normalized.includes(' 429') || normalized.includes('HTTP 429') || normalized.includes('RATE LIMIT');
  }

  private isError503(errorMessage: string): boolean {
    const normalized = errorMessage.toUpperCase();
    return normalized.includes(' 503') || normalized.includes('HTTP 503') || normalized.includes('SERVICE UNAVAILABLE');
  }

  private calculate429DelayMs(attempt: number): number {
    const expoFactor = Math.max(0, attempt - 1);
    const baseDelay = this.retry429BaseDelayMs * 2 ** expoFactor;
    const jitter = Math.floor(Math.random() * 250);
    return baseDelay + jitter;
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }

    return String(error);
  }
}
