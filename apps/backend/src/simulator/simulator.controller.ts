import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SimulatorService } from './simulator.service';

class ToggleSimulatorDto {
  enabled!: boolean;
}

@UseGuards(JwtAuthGuard)
@Controller('simulator')
export class SimulatorController {
  constructor(private readonly simulatorService: SimulatorService) {}

  @Get(':accountId/state')
  async getState(
    @Param('accountId') accountId: string,
    @Query('limit') limitRaw?: string,
  ) {
    const parsedLimit = Number.parseInt(limitRaw ?? '50', 10);
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 50;
    return this.simulatorService.getSummary(accountId, limit);
  }

  @Post(':accountId/toggle')
  async toggle(
    @Param('accountId') accountId: string,
    @Body() body: ToggleSimulatorDto,
  ) {
    const state = await this.simulatorService.setEnabled(accountId, body.enabled === true);
    return {
      success: true,
      accountId,
      enabled: state.enabled,
      balanceUsdc: state.balanceUsdc,
      maxStakeUsdc: state.maxStakeUsdc,
    };
  }

  @Post(':accountId/reset')
  async reset(
    @Param('accountId') accountId: string,
    @Query('confirm') confirmRaw?: string,
  ) {
    const confirm = confirmRaw === 'true';
    if (!confirm) {
      return {
        success: false,
        message: 'Use ?confirm=true para resetar o simulador.',
      };
    }

    const state = await this.simulatorService.reset(accountId);
    return {
      success: true,
      accountId,
      enabled: state.enabled,
      balanceUsdc: state.balanceUsdc,
      maxStakeUsdc: state.maxStakeUsdc,
    };
  }
}


