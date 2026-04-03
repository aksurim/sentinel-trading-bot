import { Module } from '@nestjs/common';
import { SimulatorService } from './simulator.service';
import { RedisModule } from '../redis/redis.module';
import { DatabaseModule } from '../database/database.module';
import { SimulatorController } from './simulator.controller';

@Module({
  imports: [RedisModule, DatabaseModule],
  controllers: [SimulatorController],
  providers: [SimulatorService],
  exports: [SimulatorService],
})
export class SimulatorModule {}
