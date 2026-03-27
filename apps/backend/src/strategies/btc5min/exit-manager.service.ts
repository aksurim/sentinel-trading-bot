import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { ClobService } from '../../polymarket/clob.service';
import { RiskService } from '../../executor/risk.service';
import { PolymarketWsService } from '../../polymarket/websocket.service';
import { StrategyConfigService } from '../strategy-config.service';
import { Position } from '@prisma/client';
import { OrderType } from '@polymarket/clob-client';

export type ExitReason = 'STOP_GAIN' | 'STOP_LOSS' | 'BTC_REVERSAL';

export interface ExitSignal {
  positionId: string;
  accountId: string;
  marketId: string;
  exitReason: ExitReason;
  entryPrice: number;
  currentPrice: number;
  exitPrice: number;
  pnl: number;
  pnlPercent: number;
  timestamp: number;
}

/**
 * ExitManagerService
 *
 * Monitora posições abertas e executa saídas antecipadas inteligentes.
 * Roda em loop a cada 500ms.
 *
 * Condições de saída:
 * 1. STOP-GAIN: token >= config.stopGainTokenPrice OU ganho >= config.stopGainPerShare
 * 2. STOP-LOSS: BTC reverteu config.stopLossBtcReversion% na Binance OU perda >= config.stopLossPerShare
 * 3. Não sair se < config.minTimeBeforeExit segundos restantes (deixa resolver)
 *
 * Toda saída passa por validação de risco antes de executar.
 */
@Injectable()
export class ExitManagerService {
  private readonly logger = new Logger(ExitManagerService.name);
  private readonly btcPriceAtEntry = new Map<string, number>();
  private readonly inFlightExits = new Set<string>();

  // Mercados do bot sao BTC 5 minutos; usamos openedAt como base para regra de tempo restante.
  private static readonly MARKET_WINDOW_SECONDS = 300;

  constructor(
    private readonly prisma: PrismaService,
    private readonly strategyConfigService: StrategyConfigService,
    private readonly redis: RedisService,
    private readonly clobService: ClobService,
    private readonly riskService: RiskService,
    private readonly configService: ConfigService,
    private readonly polymarketWsService: PolymarketWsService,
  ) {}

  /**
   * Loop principal: executar a cada 500ms
   * Itera sobre todas as posições abertas e verifica condições de saída
   */
  @Interval(500)
  async checkExitConditions(): Promise<void> {
    try {
      const openPositions = await this.prisma.position.findMany({
        where: { status: 'OPEN' },
      });

      for (const position of openPositions) {
        await this.evaluatePosition(position);
      }
    } catch (error) {
      this.logger.error('Erro ao verificar condições de saída', error);
    }
  }

  /**
   * Avaliar uma posição individual
   */
  private async evaluatePosition(position: Position): Promise<void> {
    try {
      // 1. Obter configuração efetiva da estratégia BTC 5min
      const strategyConfig = await this.strategyConfigService.getEffectiveConfig(
        position.accountId,
        'btc5min',
        'btc-updown-5m',
      );

      const config = {
        stopGainTokenPrice: strategyConfig.exitStopGainPrice,
        stopGainPerShare: strategyConfig.exitStopGainDelta,
        stopLossBtcReversion: strategyConfig.exitBtcReversalPct,
        stopLossPerShare: strategyConfig.exitStopLossDelta,
        minTimeBeforeExit: strategyConfig.exitMinSecondsRemaining,
      };

      // 2. Regra obrigatoria: nao sair se restarem < minTimeBeforeExit segundos.
      const timeRemainingSeconds = this.getEstimatedTimeRemainingSeconds(position);
      if (timeRemainingSeconds < config.minTimeBeforeExit) {
        this.logger.debug(
          `[${position.id}] Tempo insuficiente para saída (${timeRemainingSeconds}s < ${config.minTimeBeforeExit}s)`,
        );
        return;
      }

      // 3. Buscar preco atual do token da posicao (YES/NO tokenId).
      const currentPrice = await this.getCurrentTokenPrice(position.tokenId);
      const entryPrice = Number(position.entryPrice);
      const size = Number(position.size);

      if (!Number.isFinite(entryPrice) || entryPrice <= 0 || !Number.isFinite(size) || size <= 0) {
        this.logger.warn(`[${position.id}] Posicao com entryPrice/size invalidos para avaliacao de saida.`);
        return;
      }

      // 4. Calcular PnL
      const pnl = (currentPrice - entryPrice) * size;
      const pnlPercent = ((currentPrice - entryPrice) / entryPrice) * 100;
      const pnlPerShare = currentPrice - entryPrice;

      // 5. Verificar condições de saída

      // STOP-GAIN
      if (currentPrice >= config.stopGainTokenPrice || pnlPerShare >= config.stopGainPerShare) {
        await this.executeExit(
          position,
          'STOP_GAIN',
          currentPrice,
          pnl,
          pnlPercent,
        );
        return;
      }

      // STOP-LOSS
      const btcReversionPercent = await this.getBtcReversionPercent(position);
      if (btcReversionPercent >= config.stopLossBtcReversion || pnlPerShare <= -config.stopLossPerShare) {
        const reason: ExitReason =
          btcReversionPercent >= config.stopLossBtcReversion ? 'BTC_REVERSAL' : 'STOP_LOSS';
        await this.executeExit(
          position,
          reason,
          currentPrice,
          pnl,
          pnlPercent,
        );
        return;
      }
    } catch (error) {
      this.logger.error(
        `Erro ao avaliar posição ${position.id}`,
        error,
      );
    }
  }

  /**
   * Executar saída de uma posição
   */
  private async executeExit(
    position: Position,
    exitReason: ExitReason,
    exitPrice: number,
    pnl: number,
    pnlPercent: number,
  ): Promise<void> {
    if (this.inFlightExits.has(position.id)) {
      return;
    }

    this.inFlightExits.add(position.id);

    try {
      if (!(await this.validateWithRiskService(position, exitReason))) {
        return;
      }

      // 2. Em DRY_RUN, apenas log
      if (process.env.DRY_RUN === 'true') {
        this.logger.log(
          `[DRY_RUN] would exit position=${position.id} reason=${exitReason} price=${exitPrice.toFixed(
            4,
          )} pnl=${pnl.toFixed(2)}`,
        );

        await this.redis.publish(
          'position:early_exit',
          JSON.stringify({
            accountId: position.accountId,
            positionId: position.id,
            exitReason,
            entryPrice: Number(position.entryPrice),
            exitPrice,
            pnl,
            updatedAt: Date.now(),
          })
        );

        return;
      }

      const placeResult = await this.clobService.placeOrder(position.accountId, {
        tokenId: position.tokenId,
        side: 'SELL',
        amount: Number(position.size),
        requiredAmount: this.toBaseUnitsString(Number(position.size)),
        price: exitPrice,
        orderType: OrderType.FOK,
      });

      if (!placeResult.orderId.trim()) {
        this.logger.error(`[${position.id}] Falha ao criar ordem FOK de saída antecipada.`);
        return;
      }

      // 4. Atualizar posição no banco com detalhes de saída
      await this.prisma.position.update({
        where: { id: position.id },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
          pnl: pnl,
          exitType: exitReason,
          exitPrice: new (require('decimal.js'))(exitPrice.toString()),
          exitedAt: new Date(),
          btcPriceAtExit: new (require('decimal.js'))(
            (await this.redis.get('btc:price:live')) || '0'
          ),
        },
      });

      // 5. Emitir evento para dashboard
      const exitSignal: ExitSignal = {
        positionId: position.id,
        accountId: position.accountId,
        marketId: position.marketId,
        exitReason,
        entryPrice: Number(position.entryPrice),
        currentPrice: exitPrice,
        exitPrice,
        pnl,
        pnlPercent,
        timestamp: Date.now(),
      };

      await this.redis.publish(
        'position:early_exit',
        JSON.stringify({
          accountId: position.accountId,
          positionId: exitSignal.positionId,
          exitReason: exitSignal.exitReason,
          entryPrice: exitSignal.entryPrice,
          exitPrice: exitSignal.exitPrice,
          pnl: exitSignal.pnl,
          updatedAt: exitSignal.timestamp,
        })
      );

      // 6. Log
      this.logger.log(
        `✅ Saída executada [${position.id}] ${exitReason} @ ${exitPrice} (PnL: $${pnl.toFixed(2)})`,
      );
    } catch (error) {
      this.logger.error(
        `Erro ao executar saída da posição ${position.id}`,
        error,
      );
    } finally {
      this.inFlightExits.delete(position.id);
    }
  }

  /**
   * Obter preço atual do token YES para um mercado
   * (Integrar com Polymarket API)
   */
  private async getCurrentTokenPrice(tokenId: string): Promise<number> {
    try {
      const bestBidAsk = this.polymarketWsService.getBestBidAskSnapshot(tokenId);
      if (bestBidAsk) {
        const bid = Number.parseFloat(bestBidAsk.bestBid);
        const ask = Number.parseFloat(bestBidAsk.bestAsk);
        if (Number.isFinite(bid) && Number.isFinite(ask) && ask > 0) {
          return (bid + ask) / 2;
        }
      }

      const midpoint = await this.clobService.getMidpoint(tokenId);
      if (Number.isFinite(midpoint) && midpoint > 0) {
        return midpoint;
      }

      throw new Error('Midpoint invalido para token de saida.');
    } catch (error) {
      this.logger.error(`Erro ao obter preco do token ${tokenId}`, error);
      return Number.NaN;
    }
  }

  /**
   * Obter tempo restante no contrato (em segundos)
   * (Integrar com Polymarket API)
   */
  private getEstimatedTimeRemainingSeconds(position: Position): number {
    const elapsedMs = Date.now() - position.openedAt.getTime();
    const elapsedSeconds = Math.floor(elapsedMs / 1000);
    return Math.max(0, ExitManagerService.MARKET_WINDOW_SECONDS - elapsedSeconds);
  }

  /**
   * Obter porcentagem de reversão do BTC na Binance
   * Compara preço atual com último preço armazenado na entrada
   */
  private async getBtcReversionPercent(position: Position): Promise<number> {
    try {
      const raw = await this.redis.get('btc:price:live');
      if (!raw) {
        return 0;
      }

      const btcCurrentPrice = Number.parseFloat(JSON.parse(raw) as string);
      if (!Number.isFinite(btcCurrentPrice) || btcCurrentPrice <= 0) {
        return 0;
      }

      const currentEntry = this.btcPriceAtEntry.get(position.id);
      if (!currentEntry || currentEntry <= 0) {
        this.btcPriceAtEntry.set(position.id, btcCurrentPrice);
        return 0;
      }

      const movePct = ((btcCurrentPrice - currentEntry) / currentEntry) * 100;

      // Se entrou em YES, reversao e queda do BTC. Se entrou em NO, reversao e alta do BTC.
      if (position.side === 'YES') {
        return movePct < 0 ? Math.abs(movePct) : 0;
      }

      if (position.side === 'NO') {
        return movePct > 0 ? movePct : 0;
      }

      return 0;
    } catch (error) {
      this.logger.error('Erro ao calcular reversão BTC', error);
      return 0;
    }
  }

  private async validateWithRiskService(position: Position, exitReason: ExitReason): Promise<boolean> {
    try {
      // Criar um pseudo-sinal para validação (exit é essencialmente um sinal)
      const exitSignal = {
        id: `exit-${position.id}`,
        strategyId: 'EXIT_MANAGER',
        accountId: position.accountId,
        marketId: position.marketId,
        tokenId: position.tokenId,
        side: 'SELL' as const,
        strength: 1.0, // Saída sempre tem força máxima
        expiresAt: Date.now() + 60000, // 1 minuto de validade
      };

      // Validar com RiskService
      const validation = await this.riskService.validate(exitSignal as any);

      if (!validation.approved) {
        this.logger.warn(
          `[${position.id}] Saída ${exitReason} rejeitada pelo RiskService: ${validation.reason}`
        );
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error(`Erro ao validar saída com RiskService: ${error.message}`);
      return false;
    }
  }

  private toBaseUnitsString(amount: number): string {
    const units = Math.round(amount * 1_000_000);
    return `${Math.max(1, units)}`;
  }

  /**
   * Armazenar preço BTC da entrada de uma posição
   * Chamado quando nova posição é aberta
   */
  async recordBtcPriceAtEntry(positionId: string, btcPrice: number): Promise<void> {
    this.btcPriceAtEntry.set(positionId, btcPrice);
  }
}

