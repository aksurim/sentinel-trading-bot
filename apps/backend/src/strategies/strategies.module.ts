import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { RedisModule } from '../redis/redis.module';
import { Btc5minAnalyzer } from './btc5min/btc5min.analyzer';
import { LatencyMonitorService } from './btc5min/latency-monitor.service';
import { OracleTrackerService } from './btc5min/oracle-tracker.service';
import { Btc5minStrategy } from './btc5min/btc5min.strategy';

@Module({
  imports: [ConfigModule, PolymarketModule, RedisModule],
  providers: [Btc5minAnalyzer, Btc5minStrategy, LatencyMonitorService, OracleTrackerService],
  exports: [Btc5minAnalyzer, Btc5minStrategy, LatencyMonitorService, OracleTrackerService],
})
export class StrategiesModule {}

