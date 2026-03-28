import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { DatabaseModule } from '../database/database.module';
import { AccountsModule } from '../accounts/accounts.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { StrategiesModule } from '../strategies/strategies.module';
import { HeartbeatService } from './heartbeat.service';
import { RiskService } from './risk.service';
import { ExecutorService } from './executor.service';
import { BotRuntimeService } from './bot-runtime.service';

@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    DatabaseModule,
    AccountsModule,
    forwardRef(() => DashboardModule),
    forwardRef(() => StrategiesModule),
  ],
  providers: [HeartbeatService, RiskService, ExecutorService, BotRuntimeService],
  exports: [HeartbeatService, RiskService, ExecutorService, BotRuntimeService],
})
export class ExecutorModule {}

