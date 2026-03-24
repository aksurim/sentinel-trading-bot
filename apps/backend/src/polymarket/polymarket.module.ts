import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountsModule } from '../accounts/accounts.module';
import { CommonModule } from '../common/common.module';
import { DatabaseModule } from '../database/database.module';
import { BinanceWsService } from './binance-ws.service';
import { ClobService } from './clob.service';
import { PolymarketWsService } from './websocket.service';

@Module({
  imports: [ConfigModule, DatabaseModule, CommonModule, forwardRef(() => AccountsModule)],
  providers: [ClobService, PolymarketWsService, BinanceWsService],
  exports: [ClobService, PolymarketWsService, BinanceWsService],
})
export class PolymarketModule {}

