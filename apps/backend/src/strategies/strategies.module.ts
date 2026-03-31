import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { RedisModule } from '../redis/redis.module';
import { DatabaseModule } from '../database/database.module';
import { ExecutorModule } from '../executor/executor.module';
import { SimulatorModule } from '../simulator/simulator.module'; // <-- IMPORTANTE
import { Btc5minStrategy } from './btc5min/btc5min.strategy';
import { SignalBusService } from './signal-bus.service';
import { StrategyConfigController } from './strategy-config.controller';
import { StrategyConfigService } from './strategy-config.service';
import { PositionManagerService } from './btc5min/position-manager.service';

@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    RedisModule,
    DatabaseModule,
    forwardRef(() => ExecutorModule),
    SimulatorModule, // <-- Módulo do Simulador agora é uma dependência
  ],
  providers: [
    SignalBusService,
    Btc5minStrategy,
    StrategyConfigService,
    PositionManagerService,
  ],
  controllers: [StrategyConfigController],
  exports: [
    SignalBusService,
    Btc5minStrategy,
    StrategyConfigService,
    PositionManagerService,
  ],
})
export class StrategiesModule {}
