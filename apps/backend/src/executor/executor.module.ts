import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { DatabaseModule } from '../database/database.module';
import { AccountsModule } from '../accounts/accounts.module';
import { StrategiesModule } from '../strategies/strategies.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { HeartbeatService } from './heartbeat.service';
import { RiskService } from './risk.service';
import { ExecutorService } from './executor.service';

@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    DatabaseModule,
    AccountsModule,
    StrategiesModule,
    DashboardModule,
  ],
  providers: [HeartbeatService, RiskService, ExecutorService],
  exports: [HeartbeatService, RiskService, ExecutorService],
})
export class ExecutorModule {}

