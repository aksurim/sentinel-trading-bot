import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Max,
  IsObject,
} from 'class-validator';

export class UpdateStrategyConfigDto {
  @IsString()
  strategyId: string;

  @IsOptional()
  @IsString()
  marketKey?: string;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  minConfidence?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPositionUsdc?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxDailyLossUsdc?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxOpenPositions?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  arbMinProfitPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  exitStopGainPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  exitStopGainDelta?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  exitStopLossDelta?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  exitBtcReversalPct?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  exitMinSecondsRemaining?: number;

  @IsOptional()
  @IsObject()
  extraConfig?: Record<string, unknown>;
}

