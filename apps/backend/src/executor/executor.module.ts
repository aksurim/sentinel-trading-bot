import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { DatabaseModule } from '../database/database.module';
import { AccountsModule } from '../accounts/accounts.module';
import { HeartbeatService } from './heartbeat.service';
import { RiskService } from './risk.service';

@Module({
  imports: [ConfigModule, PolymarketModule, DatabaseModule, AccountsModule],
  providers: [HeartbeatService, RiskService],
  exports: [HeartbeatService, RiskService],
})
export class ExecutorModule {}

