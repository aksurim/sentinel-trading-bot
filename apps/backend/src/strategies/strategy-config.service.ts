import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountStrategy, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { UpdateStrategyConfigDto } from './dto/update-strategy-config.dto';

const SUPPORTED_STRATEGY_IDS = ['btc5min', 'yesno_arb', 'market_maker'] as const;

export interface StrategyConfigView {
  accountId: string;
  strategyId: string;
  marketKey: string | null;
  source: 'db' | 'env';
  isEnabled: boolean;
  minConfidence: number;
  maxPositionUsdc: number;
  maxDailyLossUsdc: number;
  maxOpenPositions: number;
  arbMinProfitPct: number;
  exitStopGainPrice: number;
  exitStopGainDelta: number;
  exitStopLossDelta: number;
  exitBtcReversalPct: number;
  exitMinSecondsRemaining: number;
  extraConfig: Record<string, unknown>;
}

interface StrategyDefaults {
  isEnabled: boolean;
  minConfidence: number;
  maxPositionUsdc: number;
  maxDailyLossUsdc: number;
  maxOpenPositions: number;
  arbMinProfitPct: number;
  exitStopGainPrice: number;
  exitStopGainDelta: number;
  exitStopLossDelta: number;
  exitBtcReversalPct: number;
  exitMinSecondsRemaining: number;
  extraConfig: Record<string, unknown>;
}

@Injectable()
export class StrategyConfigService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async listEffectiveConfigs(accountId: string, marketKey?: string): Promise<StrategyConfigView[]> {
    await this.ensureAccountExists(accountId);

    return Promise.all(
      SUPPORTED_STRATEGY_IDS.map((strategyId) =>
        this.getEffectiveConfig(accountId, strategyId, marketKey),
      ),
    );
  }

  async getEffectiveConfig(
    accountId: string,
    strategyId: string,
    marketKey?: string,
  ): Promise<StrategyConfigView> {
    await this.ensureAccountExists(accountId);

    const dbConfig = await this.findStoredConfig(accountId, strategyId, marketKey);
    const defaults = this.getDefaults(strategyId);

    return {
      accountId,
      strategyId,
      marketKey: marketKey ?? null,
      source: dbConfig ? 'db' : 'env',
      isEnabled: dbConfig?.isEnabled ?? defaults.isEnabled,
      minConfidence: dbConfig?.minConfidence ?? defaults.minConfidence,
      maxPositionUsdc: dbConfig?.maxPositionUsdc ?? defaults.maxPositionUsdc,
      maxDailyLossUsdc: dbConfig?.maxDailyLossUsdc ?? defaults.maxDailyLossUsdc,
      maxOpenPositions: dbConfig?.maxOpenPositions ?? defaults.maxOpenPositions,
      arbMinProfitPct: dbConfig?.arbMinProfitPct ?? defaults.arbMinProfitPct,
      exitStopGainPrice: dbConfig?.exitStopGainPrice ?? defaults.exitStopGainPrice,
      exitStopGainDelta: dbConfig?.exitStopGainDelta ?? defaults.exitStopGainDelta,
      exitStopLossDelta: dbConfig?.exitStopLossDelta ?? defaults.exitStopLossDelta,
      exitBtcReversalPct: dbConfig?.exitBtcReversalPct ?? defaults.exitBtcReversalPct,
      exitMinSecondsRemaining:
        dbConfig?.exitMinSecondsRemaining ?? defaults.exitMinSecondsRemaining,
      extraConfig: this.toObject(dbConfig?.extraConfig) ?? defaults.extraConfig,
    };
  }

  async upsertConfig(accountId: string, dto: UpdateStrategyConfigDto): Promise<StrategyConfigView> {
    await this.ensureAccountExists(accountId);

    const strategyId = dto.strategyId;
    const marketKey = dto.marketKey;

    const existing = await this.findExactConfig(accountId, strategyId, marketKey);

    const updateData = this.mapUpdateData(dto);

    if (existing) {
      await this.prismaService.accountStrategy.update({
        where: { id: existing.id },
        data: updateData,
      });
    } else {
      await this.prismaService.accountStrategy.create({
        data: this.mapCreateData(accountId, strategyId, marketKey, dto),
      });
    }

    return this.getEffectiveConfig(accountId, strategyId, marketKey);
  }

  private async ensureAccountExists(accountId: string): Promise<void> {
    const account = await this.prismaService.account.findUnique({
      where: { id: accountId },
      select: { id: true },
    });

    if (!account) {
      throw new NotFoundException('Conta nao encontrada.');
    }
  }

  private async findStoredConfig(
    accountId: string,
    strategyId: string,
    marketKey?: string,
  ): Promise<AccountStrategy | null> {
    if (marketKey) {
      const specific = await this.prismaService.accountStrategy.findFirst({
        where: {
          accountId,
          strategyId,
          marketKey,
        },
      });

      if (specific) {
        return specific;
      }
    }

    return this.prismaService.accountStrategy.findFirst({
      where: {
        accountId,
        strategyId,
        marketKey: null,
      },
    });
  }

  private async findExactConfig(
    accountId: string,
    strategyId: string,
    marketKey?: string,
  ): Promise<AccountStrategy | null> {
    return this.prismaService.accountStrategy.findFirst({
      where: {
        accountId,
        strategyId,
        marketKey: marketKey ?? null,
      },
    });
  }

  private mapUpdateData(dto: UpdateStrategyConfigDto): Prisma.AccountStrategyUpdateInput {
    return {
      isEnabled: dto.isEnabled,
      minConfidence: dto.minConfidence,
      maxPositionUsdc: dto.maxPositionUsdc,
      maxDailyLossUsdc: dto.maxDailyLossUsdc,
      maxOpenPositions: dto.maxOpenPositions,
      arbMinProfitPct: dto.arbMinProfitPct,
      exitStopGainPrice: dto.exitStopGainPrice,
      exitStopGainDelta: dto.exitStopGainDelta,
      exitStopLossDelta: dto.exitStopLossDelta,
      exitBtcReversalPct: dto.exitBtcReversalPct,
      exitMinSecondsRemaining: dto.exitMinSecondsRemaining,
      extraConfig: this.toInputJson(dto.extraConfig),
    };
  }

  private mapCreateData(
    accountId: string,
    strategyId: string,
    marketKey: string | undefined,
    dto: UpdateStrategyConfigDto,
  ): Prisma.AccountStrategyUncheckedCreateInput {
    return {
      accountId,
      strategyId,
      marketKey: marketKey ?? null,
      config: {},
      isEnabled: dto.isEnabled ?? false,
      minConfidence: dto.minConfidence,
      maxPositionUsdc: dto.maxPositionUsdc,
      maxDailyLossUsdc: dto.maxDailyLossUsdc,
      maxOpenPositions: dto.maxOpenPositions,
      arbMinProfitPct: dto.arbMinProfitPct,
      exitStopGainPrice: dto.exitStopGainPrice,
      exitStopGainDelta: dto.exitStopGainDelta,
      exitStopLossDelta: dto.exitStopLossDelta,
      exitBtcReversalPct: dto.exitBtcReversalPct,
      exitMinSecondsRemaining: dto.exitMinSecondsRemaining,
      extraConfig: this.toInputJson(dto.extraConfig),
    };
  }

  private getDefaults(strategyId: string): StrategyDefaults {
    const minConfidence =
      this.configService.get<number>('risk.minConfidence') ??
      this.configService.get<number>('risk.btc5minMinConfidence') ??
      0.65;

    return {
      isEnabled: strategyId === 'btc5min',
      minConfidence,
      maxPositionUsdc: this.configService.get<number>('risk.maxPositionUsdc') ?? 1,
      maxDailyLossUsdc: this.configService.get<number>('risk.maxDailyLossUsdc') ?? 1,
      maxOpenPositions: this.configService.get<number>('risk.maxOpenPositions') ?? 1,
      arbMinProfitPct: this.configService.get<number>('risk.arbMinProfitPct') ?? 0.03,
      exitStopGainPrice: this.configService.get<number>('exit.stopGainPrice') ?? 0.85,
      exitStopGainDelta: this.configService.get<number>('exit.stopGainDelta') ?? 0.3,
      exitStopLossDelta: this.configService.get<number>('exit.stopLossDelta') ?? 0.15,
      exitBtcReversalPct: this.configService.get<number>('exit.btcReversalPct') ?? 0.2,
      exitMinSecondsRemaining: this.configService.get<number>('exit.minSecondsRemaining') ?? 60,
      extraConfig: {},
    };
  }

  private toObject(value: Prisma.JsonValue | null | undefined): Record<string, unknown> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    return value as Record<string, unknown>;
  }

  private toInputJson(
    value: Record<string, unknown> | undefined,
  ): Prisma.InputJsonValue | undefined {
    if (!value) {
      return undefined;
    }

    return value as Prisma.InputJsonValue;
  }
}




