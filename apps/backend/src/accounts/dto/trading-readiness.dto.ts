import { IsIn, IsString, IsOptional } from 'class-validator';

export class TradingReadinessDto {
  @IsIn(['BUY', 'SELL'])
  side: 'BUY' | 'SELL';

  @IsString()
  requiredAmount: string;

  @IsOptional()
  @IsString()
  tokenId?: string;
}

