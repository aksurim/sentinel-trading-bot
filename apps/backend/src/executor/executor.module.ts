import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { DatabaseModule } from '../database/database.module';
import { AccountsModule } from '../accounts/accounts.module';
import { HeartbeatService } from './heartbeat.service';

@Module({
  imports: [ConfigModule, PolymarketModule, DatabaseModule, AccountsModule],
  providers: [HeartbeatService],
  exports: [HeartbeatService],
})
export class ExecutorModule {}

