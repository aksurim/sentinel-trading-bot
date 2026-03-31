import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountsModule } from '../accounts/accounts.module';
import { CommonModule } from '../common/common.module';
import { DatabaseModule } from '../database/database.module';
import { BinanceWsService } from './binance-ws.service';
import { Btc5mWindowStateService } from './btc5m-window-state.service';
import { ClobService } from './clob.service';
import { PolyStreamService } from './poly-stream.service';
import { PolymarketPriceWsService } from './polymarket-price-ws.service';
import { PolymarketWsService } from './websocket.service';

@Module({
  imports: [ConfigModule, DatabaseModule, CommonModule, forwardRef(() => AccountsModule)],
  providers: [
    ClobService,
    PolymarketWsService,
    BinanceWsService,
    PolyStreamService,
    PolymarketPriceWsService,
    Btc5mWindowStateService,
  ],
  exports: [
    ClobService,
    PolymarketWsService,
    BinanceWsService,
    PolyStreamService,
    PolymarketPriceWsService,
    Btc5mWindowStateService,
  ],
})
export class PolymarketModule {}

