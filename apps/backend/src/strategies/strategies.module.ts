import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { Btc5minAnalyzer } from './btc5min/btc5min.analyzer';
import { LatencyMonitorService } from './btc5min/latency-monitor.service';
import { Btc5minStrategy } from './btc5min/btc5min.strategy';

@Module({
  imports: [ConfigModule, PolymarketModule],
  providers: [Btc5minAnalyzer, Btc5minStrategy, LatencyMonitorService],
  exports: [Btc5minAnalyzer, Btc5minStrategy, LatencyMonitorService],
})
export class StrategiesModule {}

