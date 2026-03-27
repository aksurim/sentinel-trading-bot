import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { StrategyConfigQueryDto } from './dto/strategy-config-query.dto';
import { UpdateStrategyConfigDto } from './dto/update-strategy-config.dto';
import { StrategyConfigService } from './strategy-config.service';

@Controller('/accounts/:accountId/strategies')
@UseGuards(JwtAuthGuard)
export class StrategyConfigController {
  constructor(private readonly strategyConfigService: StrategyConfigService) {}

  @Get()
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async getStrategies(
    @Param('accountId') accountId: string,
    @Query() query: StrategyConfigQueryDto,
  ) {
    if (query.strategyId) {
      const config = await this.strategyConfigService.getEffectiveConfig(
        accountId,
        query.strategyId,
        query.marketKey,
      );

      return {
        success: true,
        data: config,
      };
    }

    const configs = await this.strategyConfigService.listEffectiveConfigs(accountId, query.marketKey);
    return {
      success: true,
      data: configs,
    };
  }

  @Patch()
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async updateStrategy(
    @Param('accountId') accountId: string,
    @Body() dto: UpdateStrategyConfigDto,
  ) {
    const config = await this.strategyConfigService.upsertConfig(accountId, dto);

    return {
      success: true,
      message: 'Configuracao de estrategia salva com sucesso.',
      data: config,
    };
  }
}

