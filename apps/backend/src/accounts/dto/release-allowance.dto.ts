import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Matches } from 'class-validator';

const baseUnitsRegex = /^\d+$/;

export class ReleaseAllowanceDto {
  @IsIn(['BUY', 'SELL'])
  side!: 'BUY' | 'SELL';

  @IsIn(['EXATO', 'MAX'])
  scope!: 'EXATO' | 'MAX';

  @IsOptional()
  @IsString()
  @Matches(baseUnitsRegex)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  amount?: string;

  @IsOptional()
  @IsBoolean()
  negRisk?: boolean;
}

