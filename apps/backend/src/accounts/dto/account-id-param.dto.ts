import { IsString, Matches } from 'class-validator';

// Prisma CUID padrao: c + 24 chars alfanumericos minusculos.
const cuidRegex = /^c[a-z0-9]{24}$/;

export class AccountIdParamDto {
  @IsString()
  @Matches(cuidRegex)
  id!: string;
}

