import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from '../database/database.module';
import { PolymarketModule } from '../polymarket/polymarket.module';
import { ExecutorModule } from '../executor/executor.module';
import { StrategiesModule } from '../strategies/strategies.module';
import { DashboardGateway } from './dashboard.gateway';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    PolymarketModule,
    forwardRef(() => ExecutorModule),
    forwardRef(() => StrategiesModule),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('auth.jwtSecret') ?? '',
      }),
    }),
  ],
  providers: [DashboardGateway],
  exports: [DashboardGateway],
})
export class DashboardModule {}

