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
import { ExecutorController } from './executor.controller';
import { AccountPreflightService } from './account-preflight.service';

@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    DatabaseModule,
    AccountsModule,
    forwardRef(() => DashboardModule),
    forwardRef(() => StrategiesModule),
  ],
  controllers: [ExecutorController],
  providers: [HeartbeatService, RiskService, ExecutorService, AccountPreflightService],
  exports: [HeartbeatService, RiskService, ExecutorService, AccountPreflightService],
})
export class ExecutorModule {}

