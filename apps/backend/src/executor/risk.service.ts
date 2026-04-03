import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { StrategyConfigService } from '../strategies/strategy-config.service';
import { RedisService } from '../redis/redis.service';
import { ClobService } from '../polymarket/clob.service';
import { PolymarketWsService } from '../polymarket/websocket.service';

const MARKET_ORDERBOOK_LIVE_KEY = 'btc5m:orderbook:live';
const SETTLEMENT_HIGH_MID = 0.99;
const SETTLEMENT_LOW_MID = 0.01;
const DRAWDOWN_BALANCE_CACHE_TTL_MS = 10_000;
const DRAWDOWN_REQUIRED_AMOUNT_BASE_UNITS = '1';

interface DrawdownSnapshot {
  balanceUsdc: number;
  peakUsdc: number;
  fetchedAt: number;
}

/**
 * Interface mínima de TradingSignal para validação
 */
interface TradingSignal {
  id: string;
  accountId: string;
  marketId: string;
  tokenId: string;
  strategyId: string;
  expiresAt: number;
  suggestedSize?: number;
  [key: string]: unknown;
}

/**
 * Resultado da validação de risco
 */
export interface RiskValidationResult {
  approved: boolean;
  reason?: string;
  rejectCode?: string;
}

/**
 * RiskService - Validação de risco para sinais de trading
 *
 * Responsável por:
 * - Validar sinais antes de execução
 * - Garantir limites de risco (daily loss, posições abertas, etc.)
 * - Registrar rejeições em BotLog
 *
 * Validações (nesta ordem):
 * 1. Sinal não expirado
 * 2. Conta existe e está ativa
 * 3. Daily loss < MAX_DAILY_LOSS_USDC
 * 4. Posições abertas < MAX_OPEN_POSITIONS
 * 5. Tamanho sugerido <= MAX_POSITION_USDC
 * 6. Sem posição duplicada (últimas 2 min)
 * 7. Mercado ainda está ativo (não resolvido)
 */
@Injectable()
export class RiskService {
  private readonly logger = new Logger('RiskService');
  private readonly drawdownByAccount = new Map<string, DrawdownSnapshot>();

  private readonly fallbackMaxPositionUsdc: number;
  private readonly fallbackMaxDailyLossUsdc: number;
  private readonly fallbackMaxOpenPositions: number;

  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
    private readonly strategyConfigService: StrategyConfigService,
    private readonly redisService: RedisService,
    private readonly clobService: ClobService,
    private readonly polymarketWsService: PolymarketWsService,
  ) {
    this.fallbackMaxPositionUsdc = this.configService.get<number>(
      'risk.maxPositionUsdc',
      1,
    );
    this.fallbackMaxDailyLossUsdc = this.configService.get<number>(
      'risk.maxDailyLossUsdc',
      1,
    );
    this.fallbackMaxOpenPositions = this.configService.get<number>(
      'risk.maxOpenPositions',
      5,
    );

    this.logger.log(
      `RiskService inicializado com limites: ` +
      `max_position=${this.fallbackMaxPositionUsdc}$, ` +
      `max_daily_loss=${this.fallbackMaxDailyLossUsdc}$, ` +
      `max_open=${this.fallbackMaxOpenPositions}`,
    );
  }

  /**
   * Validar sinal antes de execução
   * Retorna { approved: true } ou { approved: false, reason, rejectCode }
   */
  async validate(signal: TradingSignal): Promise<RiskValidationResult> {
    try {
      // Validação 1: Sinal não expirado
      if (signal.expiresAt < Date.now()) {
        return this.rejectSignal(
          'SIGNAL_EXPIRED',
          `Sinal expirou em ${new Date(signal.expiresAt).toISOString()}`
        );
      }

      // Validação 2: Conta existe e está ativa
      const account = await this.prismaService.account.findUnique({
        where: { id: signal.accountId },
      });

      if (!account) {
        return this.rejectSignal(
          'ACCOUNT_NOT_FOUND',
          `Conta ${signal.accountId} não existe`
        );
      }

      if (!account.isActive) {
        return this.rejectSignal(
          'ACCOUNT_INACTIVE',
          `Conta ${signal.accountId} está desativada`
        );
      }

      const limits = await this.getRiskLimits(signal);

      // Validação 3: Daily loss < MAX_DAILY_LOSS_USDC
      const dailyLoss = await this.calculateDailyLoss(signal.accountId);
      if (dailyLoss < -limits.maxDailyLossUsdc) {
        await this.logRejection(signal, 'DAILY_LOSS_EXCEEDED', dailyLoss);
        return this.rejectSignal(
          'DAILY_LOSS_EXCEEDED',
          `Daily loss de $${Math.abs(dailyLoss).toFixed(2)} excede limite de $${limits.maxDailyLossUsdc}`,
        );
      }

      if (limits.maxDrawdownPct > 0) {
        const drawdownCheck = await this.checkMaxDrawdown(signal.accountId, limits.maxDrawdownPct);
        if (!drawdownCheck.approved) {
          await this.logRejection(signal, drawdownCheck.rejectCode ?? 'MAX_DRAWDOWN_EXCEEDED', drawdownCheck.reason ?? '-');
          return drawdownCheck;
        }
      }

      // Validação 4: Posições abertas < MAX_OPEN_POSITIONS
      const openPositionsCount = await this.prismaService.position.count({
        where: {
          accountId: signal.accountId,
          status: 'OPEN',
        },
      });

      if (openPositionsCount >= limits.maxOpenPositions) {
        await this.logRejection(
          signal,
          'MAX_POSITIONS_REACHED',
          openPositionsCount
        );
        return this.rejectSignal(
          'MAX_POSITIONS_REACHED',
          `Conta tem ${openPositionsCount} posições abertas (máximo: ${limits.maxOpenPositions})`,
        );
      }

      // Validação 5: Tamanho sugerido <= MAX_POSITION_USDC
      const suggestedSize = signal.suggestedSize || limits.maxPositionUsdc;
      if (suggestedSize > limits.maxPositionUsdc) {
        await this.logRejection(signal, 'POSITION_SIZE_EXCEEDED', suggestedSize);
        return this.rejectSignal(
          'POSITION_SIZE_EXCEEDED',
          `Tamanho de $${suggestedSize.toFixed(2)} excede limite de $${limits.maxPositionUsdc}`,
        );
      }

      // Validação 6: Sem posição duplicada (últimas 2 min)
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
      const duplicatePosition = await this.prismaService.position.findFirst({
        where: {
          accountId: signal.accountId,
          marketId: signal.marketId,
          openedAt: {
            gte: twoMinutesAgo,
          },
        },
      });

      if (duplicatePosition) {
        await this.logRejection(signal, 'DUPLICATE_POSITION', duplicatePosition.id);
        return this.rejectSignal(
          'DUPLICATE_POSITION',
          `Posição duplicada no mesmo mercado em ${duplicatePosition.openedAt.toISOString()}`
        );
      }

      // Validação 7: bloquear mercado em liquidação precoce (MID extremo 99/0 ou 0/99)
      const isSettledEarly = await this.isMarketSettledEarly(signal.marketId);
      if (isSettledEarly) {
        await this.logRejection(signal, 'MARKET_SETTLED_PRECOCE', signal.marketId);
        return this.rejectSignal(
          'MARKET_SETTLED_PRECOCE',
          `Mercado ${signal.marketId} em estado de liquidacao precoce. Aguardando proximo mercado.`,
        );
      }

      // Validacao 8: bloquear mercado ja resolvido via feed WS market_resolved
      if (this.polymarketWsService.isMarketResolved(signal.marketId)) {
        await this.logRejection(signal, 'MARKET_RESOLVED_WS', signal.marketId);
        return this.rejectSignal(
          'MARKET_RESOLVED_WS',
          `Mercado ${signal.marketId} marcado como resolvido no feed WS. Entrada bloqueada.`,
        );
      }

      // ✅ Sinal aprovado!
      this.logger.debug(
        `[${signal.accountId}] Sinal aprovado: ${signal.strategyId} | ` +
        `Mercado: ${signal.marketId} | Tamanho: $${suggestedSize.toFixed(2)}`
      );

      return { approved: true };
    } catch (error) {
      this.logger.error(`Erro ao validar sinal: ${error.message}`);
      return this.rejectSignal(
        'VALIDATION_ERROR',
        `Erro interno: ${error.message}`
      );
    }
  }

  private async getRiskLimits(signal: TradingSignal): Promise<{
    maxPositionUsdc: number;
    maxDailyLossUsdc: number;
    maxOpenPositions: number;
    maxDrawdownPct: number;
  }> {
    try {
      const config = await this.strategyConfigService.getEffectiveConfig(
        signal.accountId,
        signal.strategyId,
        this.resolveMarketKey(signal.strategyId),
      );

      return {
        maxPositionUsdc: config.maxPositionUsdc,
        maxDailyLossUsdc: config.maxDailyLossUsdc,
        maxOpenPositions: config.maxOpenPositions,
        maxDrawdownPct: this.extractMaxDrawdownPct(config.extraConfig),
      };
    } catch {
      return {
        maxPositionUsdc: this.fallbackMaxPositionUsdc,
        maxDailyLossUsdc: this.fallbackMaxDailyLossUsdc,
        maxOpenPositions: this.fallbackMaxOpenPositions,
        maxDrawdownPct: 0,
      };
    }
  }

  private extractMaxDrawdownPct(extraConfig: Record<string, unknown>): number {
    const simulator = this.toObject(extraConfig.simulator);
    const risk = this.toObject(extraConfig.risk);

    const simulatorValue = this.toFiniteNumber(simulator?.maxDrawdownPct);
    if (simulatorValue !== null && simulatorValue >= 0) {
      return simulatorValue;
    }

    const riskValue = this.toFiniteNumber(risk?.maxDrawdownPct);
    if (riskValue !== null && riskValue >= 0) {
      return riskValue;
    }

    return 0;
  }

  private async checkMaxDrawdown(accountId: string, maxDrawdownPct: number): Promise<RiskValidationResult> {
    const snapshot = await this.getDrawdownSnapshot(accountId);
    if (!snapshot || snapshot.peakUsdc <= 0) {
      return { approved: true };
    }

    const drawdownPct = ((snapshot.peakUsdc - snapshot.balanceUsdc) / snapshot.peakUsdc) * 100;
    if (drawdownPct < maxDrawdownPct) {
      return { approved: true };
    }

    return this.rejectSignal(
      'MAX_DRAWDOWN_EXCEEDED',
      `Perda maior que o permitido: drawdown ${drawdownPct.toFixed(2)}% >= limite ${maxDrawdownPct.toFixed(2)}% (pico=$${snapshot.peakUsdc.toFixed(2)} saldo=$${snapshot.balanceUsdc.toFixed(2)}).`,
    );
  }

  private async getDrawdownSnapshot(accountId: string): Promise<DrawdownSnapshot | null> {
    const cached = this.drawdownByAccount.get(accountId);
    const now = Date.now();
    if (cached && now - cached.fetchedAt < DRAWDOWN_BALANCE_CACHE_TTL_MS) {
      return cached;
    }

    try {
      const readiness = await this.clobService.getTradingReadiness(accountId, {
        side: 'BUY',
        requiredAmount: DRAWDOWN_REQUIRED_AMOUNT_BASE_UNITS,
      });

      const balanceUsdc = this.baseUnitsToUsdc(readiness.balance);
      const peakUsdc = cached ? Math.max(cached.peakUsdc, balanceUsdc) : balanceUsdc;
      const snapshot: DrawdownSnapshot = {
        balanceUsdc,
        peakUsdc,
        fetchedAt: now,
      };

      this.drawdownByAccount.set(accountId, snapshot);
      return snapshot;
    } catch (error) {
      this.logger.warn(
        `[RiskService] Falha ao atualizar saldo para drawdown da conta ${accountId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      return cached ?? null;
    }
  }

  private baseUnitsToUsdc(value: string | undefined): number {
    if (!value || !/^\d+$/.test(value)) {
      return 0;
    }

    const amount = Number(value) / 1_000_000;
    return Number.isFinite(amount) ? amount : 0;
  }

  private toObject(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    return value as Record<string, unknown>;
  }

  private toFiniteNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }

  private resolveMarketKey(strategyId: string): string | undefined {
    if (strategyId === 'btc5min') {
      return 'btc-updown-5m';
    }

    return undefined;
  }

  private async isMarketSettledEarly(marketId: string): Promise<boolean> {
    const raw = await this.redisService.get(MARKET_ORDERBOOK_LIVE_KEY);
    if (!raw) {
      return false;
    }

    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed === null || typeof parsed !== 'object') {
        return false;
      }

      const payload = parsed as Record<string, unknown>;
      if (payload.marketId !== marketId) {
        return false;
      }

      if (!Array.isArray(payload.entries)) {
        return false;
      }

      const entries = payload.entries as unknown[];
      const upMid = this.readOutcomeMid(entries, 'UP');
      const downMid = this.readOutcomeMid(entries, 'DOWN');
      if (upMid === null || downMid === null) {
        return false;
      }

      return (
        (upMid >= SETTLEMENT_HIGH_MID && downMid <= SETTLEMENT_LOW_MID)
        || (downMid >= SETTLEMENT_HIGH_MID && upMid <= SETTLEMENT_LOW_MID)
      );
    } catch {
      return false;
    }
  }

  private readOutcomeMid(entries: unknown[], outcomeSide: 'UP' | 'DOWN'): number | null {
    for (const entry of entries) {
      if (entry === null || typeof entry !== 'object') {
        continue;
      }

      const value = entry as Record<string, unknown>;
      if (value.outcomeSide !== outcomeSide) {
        continue;
      }

      return this.normalizeProbability(value.midpoint);
    }

    return null;
  }

  private normalizeProbability(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return null;
    }

    if (value <= 1) {
      return value;
    }

    if (value <= 100) {
      return value / 100;
    }

    return null;
  }

  /**
   * Calcular daily loss da conta (P&L negativo das últimas 24h)
   * Para esta versão inicial, retorna 0 (será implementado em fase posterior)
   */
  private async calculateDailyLoss(accountId: string): Promise<number> {
    // TODO: Implementar cálculo real de daily loss comparando preços de entrada/saída
    // Por enquanto retorna 0 para não bloquear
    return 0;
  }

  /**
   * Helper: rejeitar sinal com código e razão
   */
  private rejectSignal(
    rejectCode: string,
    reason: string
  ): RiskValidationResult {
    this.logger.warn(`Sinal rejeitado [${rejectCode}]: ${reason}`);
    return {
      approved: false,
      reason,
      rejectCode,
    };
  }

  /**
   * Registrar rejeição em BotLog
   */
  private async logRejection(
    signal: TradingSignal,
    rejectCode: string,
    details: unknown
  ): Promise<void> {
    try {
      await this.prismaService.botLog.create({
        data: {
          accountId: signal.accountId,
          level: 'WARN',
          message: `Sinal rejeitado: ${rejectCode}`,
          metadata: {
            signalId: signal.id,
            strategyId: signal.strategyId,
            marketId: signal.marketId,
            rejectCode,
            details: String(details),
          } as any, // Casting para evitar erro de tipo no Prisma JSON
        },
      });
    } catch (error) {
      this.logger.error(`Falha ao registrar rejeição: ${error.message}`);
    }
  }
}



