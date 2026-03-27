import { IsOptional, IsString } from 'class-validator';

export class StrategyConfigQueryDto {
  @IsOptional()
  @IsString()
  strategyId?: string;

  @IsOptional()
  @IsString()
  marketKey?: string;
}

