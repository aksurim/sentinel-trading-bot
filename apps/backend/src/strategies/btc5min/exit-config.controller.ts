import { Controller, Get, Put, Post, Param, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ExitConfigService } from './exit-config.service';
import type { ExitConfigDto } from './exit-config.service';

/**
 * ExitConfigController
 *
 * Endpoints para gerenciar configurações de saída (stop-gain/stop-loss)
 * por conta.
 *
 * POST   /accounts/:accountId/exit-config         → atualizar config
 * GET    /accounts/:accountId/exit-config         → obter config
 * POST   /accounts/:accountId/exit-config/reset   → resetar para padrões
 */
@Controller('/accounts/:accountId/exit-config')
@UseGuards(JwtAuthGuard)
export class ExitConfigController {
  constructor(private exitConfigService: ExitConfigService) {}

  /**
   * GET /accounts/:accountId/exit-config
   *
   * Obter configuração de saída da conta
   * Se não existir, cria com valores padrão automaticamente
   */
  @Get()
  async getConfig(@Param('accountId') accountId: string) {
    const config = await this.exitConfigService.getConfig(accountId);
    return {
      success: true,
      data: config,
    };
  }

  /**
   * PUT /accounts/:accountId/exit-config
   *
   * Atualizar configuração de saída
   *
   * Body:
   * {
   *   "stopGainTokenPrice": 0.85,
   *   "stopGainPerShare": 0.30,
   *   "stopLossBtcReversion": 0.20,
   *   "stopLossPerShare": 0.15,
   *   "minTimeBeforeExit": 60
   * }
   */
  @Put()
  async updateConfig(
    @Param('accountId') accountId: string,
    @Body() dto: ExitConfigDto,
  ) {
    const config = await this.exitConfigService.updateConfig(accountId, dto);
    return {
      success: true,
      message: 'Configuração de saída atualizada com sucesso',
      data: config,
    };
  }

  /**
   * POST /accounts/:accountId/exit-config/reset
   *
   * Resetar para valores padrão
   */
  @Post('/reset')
  async resetToDefaults(@Param('accountId') accountId: string) {
    const config = await this.exitConfigService.resetToDefaults(accountId);
    return {
      success: true,
      message: 'Configuração de saída resetada para valores padrão',
      data: config,
    };
  }
}


