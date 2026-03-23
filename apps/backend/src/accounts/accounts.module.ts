import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { ClobService } from '../polymarket/clob.service';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';

@Module({
  imports: [ConfigModule, DatabaseModule],
  controllers: [AccountsController],
  providers: [AccountsService, ClobService],
  exports: [AccountsService],
})
export class AccountsModule {}



