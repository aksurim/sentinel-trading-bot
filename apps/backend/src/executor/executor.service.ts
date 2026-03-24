import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { ClobService } from '../polymarket/clob.service';
import { SignalBusService } from '../strategies/signal-bus.service';
import { RiskService } from './risk.service';
import { DashboardGateway } from '../dashboard/dashboard.gateway';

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
  strength: number;
  expiresAt: number;
  suggestedSize?: number;
  [key: string]: unknown;
}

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
  private readonly logger = new Logger('ExecutorService');
  private unsubscribeBroadcast: (() => void) | null = null;
  private dryRunMode: boolean = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
    private readonly clobService: ClobService,
    private readonly signalBusService: SignalBusService,
    private readonly riskService: RiskService,
    private readonly dashboardGateway: DashboardGateway
  ) {
    this.dryRunMode = this.configService.get<boolean>('executor.dryRun', false);
  }

  onModuleInit() {
    this.logger.log(
      `ExecutorService inicializado (DRY_RUN=${this.dryRunMode})`
    );

    // Subscrever ao broadcast do SignalBus para TODOS os sinais
    this.unsubscribeBroadcast = this.signalBusService.subscribeBroadcast(
      (signal: TradingSignal) => {
        this.handleSignal(signal).catch((error) => {
          this.logger.error(`Erro ao processar sinal ${signal.id}: ${error.message}`);
        });
      }
    );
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
      `[${signal.accountId}] Processando sinal: ${signal.strategyId} | ` +
      `Mercado: ${signal.marketId}`
    );

    // PASSO 1: Validar sinal
    const validation = await this.riskService.validate(signal);

    if (!validation.approved) {
      // Sinal rejeitado
      await this.handleRejectedSignal(signal, validation.reason!);
      return;
    }

    // PASSO 2: Sinal aprovado - executar ordem
    await this.executeSignal(signal);
  }

  /**
   * Rejeitar sinal e emitir evento
   */
  private async handleRejectedSignal(
    signal: TradingSignal,
    reason: string
  ): Promise<void> {
    this.logger.warn(
      `[${signal.accountId}] Sinal REJEITADO: ${reason}`
    );

    // Registrar em BotLog
    await this.prismaService.botLog.create({
      data: {
        accountId: signal.accountId,
        level: 'WARN',
        message: `Sinal rejeitado pelo RiskService`,
        metadata: {
          signalId: signal.id,
          strategyId: signal.strategyId,
          marketId: signal.marketId,
          reason,
        } as any,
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
    const suggestedSize = signal.suggestedSize || 1; // 1 USDC padrão

    try {
      // DRY_RUN mode: apenas log, sem executar ordem real
      if (this.dryRunMode) {
        this.logger.log(
          `[DRY_RUN] ${signal.accountId} | ` +
          `${signal.strategyId} | ${signal.side} ${signal.tokenId} | ` +
          `Size: $${suggestedSize.toFixed(2)}`
        );

        // Ainda assim emitir evento (para UI não ficar em silêncio)
        this.dashboardGateway.emitSignalNew({
          accountId: signal.accountId,
          signal: { ...signal, dryRun: true },
          timestamp: Date.now(),
        });

        return;
      }

      // MODO REAL: Criar ordem via ClobService
      this.logger.log(
        `[${signal.accountId}] Executando ordem: ${signal.side} ` +
        `Token ${signal.tokenId} | Size: $${suggestedSize.toFixed(2)}`
      );

      // Usar ClobService que já gerencia o cliente CLOB
      const orderResult = await this.clobService.placeOrder(
        signal.accountId,
        {
          tokenId: signal.tokenId,
          side: signal.side === 'BUY_YES' ? 'BUY' : 'SELL',
          price: 0.5, // Preço de execução (50 centavos como padrão)
          amount: suggestedSize, // Tamanho em USDC (number)
          requiredAmount: suggestedSize.toString(), // Montante mínimo (string)
          orderType: 'FOK' as any, // Fill or Kill
        }
      );

      // Verificar se ordem foi criada
      if (!orderResult || !orderResult.orderId) {
        await this.handleOrderError(signal, 'NO_ORDER_RESPONSE');
        return;
      }

      const orderId = orderResult.orderId;
      const feeBps = 0; // Será calculado pelo ClobService

      // Ordem foi executada - registrar no banco
      // Criar Trade record
      const trade = await this.prismaService.trade.create({
        data: {
          accountId: signal.accountId,
          positionId: '', // Será preenchido após criar Position
          orderId: orderId,
          strategyId: signal.strategyId,
          entryPrice: new (require('decimal.js'))('0.5'), // Preço de execução
          size: new (require('decimal.js'))(suggestedSize.toString()),
          fee: new (require('decimal.js'))(feeBps.toString()),
          status: 'EXECUTED',
          signal: signal as any,
        },
      });

      // Criar Position record
      const position = await this.prismaService.position.create({
        data: {
          accountId: signal.accountId,
          marketId: signal.marketId,
          tokenId: signal.tokenId,
          side: signal.side,
          entryPrice: new (require('decimal.js'))('0.5'),
          size: new (require('decimal.js'))(suggestedSize.toString()),
          status: 'OPEN',
          entryLagMs: Math.floor(Date.now() - signal.expiresAt + 300000), // Aproximado
        },
      });

      // Atualizar Trade com positionId
      await this.prismaService.trade.update({
        where: { id: trade.id },
        data: { positionId: position.id },
      });

      // Registrar em BotLog
      await this.prismaService.botLog.create({
        data: {
          accountId: signal.accountId,
          level: 'INFO',
          message: `Ordem executada com sucesso`,
          metadata: {
            signalId: signal.id,
            tradeId: trade.id,
            positionId: position.id,
            orderId: orderId,
            size: suggestedSize,
            fee: feeBps,
          } as any,
        },
      });

      // Emitir evento Socket.io
      this.dashboardGateway.emitSignalExecuted({
        accountId: signal.accountId,
        orderId: orderId,
        positionId: position.id,
        strategyId: signal.strategyId,
        status: 'EXECUTED',
        signal: signal as any,
        executedAt: new Date().toISOString(),
      });

      this.logger.log(
        `✅ [${signal.accountId}] Ordem executada: ${orderId} | ` +
        `Position: ${position.id}`
      );
    } catch (error) {
      await this.handleOrderError(signal, String(error));
    }
  }

  /**
   * Tratar erro na execução da ordem
   */
  private async handleOrderError(
    signal: TradingSignal,
    error: string
  ): Promise<void> {
    this.logger.error(
      `[${signal.accountId}] Erro ao executar ordem: ${error}`
    );

    await this.prismaService.botLog.create({
      data: {
        accountId: signal.accountId,
        level: 'ERROR',
        message: `Falha ao executar ordem`,
        metadata: {
          signalId: signal.id,
          error,
        } as any,
      },
    });

    this.dashboardGateway.emitSignalNew({
      accountId: signal.accountId,
      signal: { ...signal, error, failed: true },
      timestamp: Date.now(),
    });
  }
}
















