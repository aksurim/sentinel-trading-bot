import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ExitConfig } from '@prisma/client';

export interface ExitConfigDto {
  stopGainTokenPrice?: number;
  stopGainPerShare?: number;
  stopLossBtcReversion?: number;
  stopLossPerShare?: number;
  minTimeBeforeExit?: number;
}

/**
 * ExitConfigService
 *
 * Gerencia as configurações de saída para cada conta.
 * Permite que o usuário customize os valores de stop-gain/stop-loss
 * via dashboard.
 */
@Injectable()
export class ExitConfigService {
  constructor(private prisma: PrismaService) {}

  /**
   * Obter configuração de saída para uma conta
   * Se não existir, cria com valores padrão
   */
  async getConfig(accountId: string): Promise<ExitConfig> {
    let config = await this.prisma.exitConfig.findUnique({
      where: { accountId },
    });

    if (!config) {
      config = await this.createDefaultConfig(accountId);
    }

    return config;
  }

  /**
   * Criar configuração com valores padrão
   */
  private async createDefaultConfig(accountId: string): Promise<ExitConfig> {
    return this.prisma.exitConfig.create({
      data: {
        accountId,
        stopGainTokenPrice: 0.85,
        stopGainPerShare: 0.30,
        stopLossBtcReversion: 0.20,
        stopLossPerShare: 0.15,
        minTimeBeforeExit: 60,
      },
    });
  }

  /**
   * Atualizar configuração de saída
   */
  async updateConfig(
    accountId: string,
    dto: ExitConfigDto,
    updatedBy?: string,
  ): Promise<ExitConfig> {
    // Garantir que a config existe
    const existing = await this.getConfig(accountId);

    return this.prisma.exitConfig.update({
      where: { accountId },
      data: {
        stopGainTokenPrice:
          dto.stopGainTokenPrice ?? existing.stopGainTokenPrice,
        stopGainPerShare: dto.stopGainPerShare ?? existing.stopGainPerShare,
        stopLossBtcReversion:
          dto.stopLossBtcReversion ?? existing.stopLossBtcReversion,
        stopLossPerShare: dto.stopLossPerShare ?? existing.stopLossPerShare,
        minTimeBeforeExit: dto.minTimeBeforeExit ?? existing.minTimeBeforeExit,
        updatedBy,
      },
    });
  }

  /**
   * Resetar para valores padrão
   */
  async resetToDefaults(accountId: string): Promise<ExitConfig> {
    return this.updateConfig(accountId, {
      stopGainTokenPrice: 0.85,
      stopGainPerShare: 0.30,
      stopLossBtcReversion: 0.20,
      stopLossPerShare: 0.15,
      minTimeBeforeExit: 60,
    });
  }

  /**
   * Deletar configuração (para teste, usar com cuidado)
   */
  async deleteConfig(accountId: string): Promise<void> {
    await this.prisma.exitConfig.delete({
      where: { accountId },
    });
  }
}

