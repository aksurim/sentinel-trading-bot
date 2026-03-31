import { Module } from '@nestjs/common';
import { SimulatorService } from './simulator.service';
import { RedisModule } from '../redis/redis.module';
import { SimulatorController } from './simulator.controller';

@Module({
  imports: [RedisModule],
  controllers: [SimulatorController],
  providers: [SimulatorService],
  exports: [SimulatorService],
})
export class SimulatorModule {}
