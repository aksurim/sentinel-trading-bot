import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { RedisModule } from '../redis/redis.module';
import { DatabaseModule } from '../database/database.module';
import { ExecutorModule } from '../executor/executor.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { Btc5minAnalyzer } from './btc5min/btc5min.analyzer';
import { LatencyMonitorService } from './btc5min/latency-monitor.service';
import { OracleTrackerService } from './btc5min/oracle-tracker.service';
import { Btc5minStrategy } from './btc5min/btc5min.strategy';
import { ExitConfigService } from './btc5min/exit-config.service';
import { ExitConfigController } from './btc5min/exit-config.controller';
import { ExitManagerService } from './btc5min/exit-manager.service';
import { SignalBusService } from './signal-bus.service';

@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    RedisModule,
    DatabaseModule,
    ExecutorModule,
    DashboardModule,
  ],
  providers: [
    SignalBusService,
    Btc5minAnalyzer,
    Btc5minStrategy,
    LatencyMonitorService,
    OracleTrackerService,
    ExitConfigService,
    ExitManagerService,
  ],
  controllers: [ExitConfigController],
  exports: [
    SignalBusService,
    Btc5minAnalyzer,
    Btc5minStrategy,
    LatencyMonitorService,
    OracleTrackerService,
    ExitConfigService,
    ExitManagerService,
  ],
})
export class StrategiesModule {}

