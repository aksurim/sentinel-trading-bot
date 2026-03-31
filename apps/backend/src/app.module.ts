import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AccountsModule } from './accounts/accounts.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import configuration from './config/configuration';
import { validationSchema } from './config/validation.schema';
import { DatabaseModule } from './database/database.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { ExecutorModule } from './executor/executor.module';
import { PolymarketModule } from './polymarket/polymarket.module';
import { RedisModule } from './redis/redis.module';
import { SimulatorModule } from './simulator/simulator.module';
import { StrategiesModule } from './strategies/strategies.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      load: [configuration],
      validationSchema,
      cache: true,
    }),
    ScheduleModule.forRoot(),
    CommonModule,
    AuthModule,
    AccountsModule,
    ExecutorModule,
    DashboardModule,
    PolymarketModule,
    DatabaseModule,
    RedisModule,
    SimulatorModule,
    StrategiesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
