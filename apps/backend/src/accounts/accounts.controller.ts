import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Body,
  ValidationPipe,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClobService } from '../polymarket/clob.service';
import { AccountsService } from './accounts.service';
import { AccountIdParamDto } from './dto/account-id-param.dto';
import { CreateAccountDto } from './dto/create-account.dto';
import { ReleaseAllowanceDto } from './dto/release-allowance.dto';
import { TradingReadinessDto } from './dto/trading-readiness.dto';

@Controller('accounts')
@UseGuards(JwtAuthGuard)
export class AccountsController {
  constructor(
    private readonly accountsService: AccountsService,
    private readonly clobService: ClobService,
  ) {}

  @Post()
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async create(@Body() body: CreateAccountDto) {
    return this.accountsService.create({
      name: body.name,
      walletAddress: body.walletAddress.toLowerCase(),
      signatureType: body.signatureType,
      privateKey: body.privateKey,
      apiKey: body.apiKey,
      secret: body.secret,
      passphrase: body.passphrase,
    });
  }

  @Get()
  async findAll() {
    return this.accountsService.findAll();
  }

  @Get(':id')
  @UsePipes(new ValidationPipe({ transform: true }))
  async findOne(@Param() params: AccountIdParamDto) {
    const account = await this.accountsService.findOne(params.id);

    if (!account) {
      throw new NotFoundException('Conta nao encontrada.');
    }

    return account;
  }

  @Patch(':id/toggle-active')
  @UsePipes(new ValidationPipe({ transform: true }))
  async toggleActive(@Param() params: AccountIdParamDto) {
    const account = await this.accountsService.findOne(params.id);

    if (!account) {
      throw new NotFoundException('Conta nao encontrada.');
    }

    return this.accountsService.toggleActive(params.id);
  }

  @Post(':id/allowance/release')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async releaseAllowance(
    @Param() params: AccountIdParamDto,
    @Body() body: ReleaseAllowanceDto,
  ) {
    const account = await this.accountsService.findOne(params.id);

    if (!account) {
      throw new NotFoundException('Conta nao encontrada.');
    }

    try {
      const result = await this.clobService.releaseAllowance(params.id, {
        side: body.side,
        scope: body.scope,
        amount: body.amount,
        negRisk: body.negRisk,
      });

      return {
        success: true,
        txHashes: result.txHashes,
        message: 'Conta proxy wallet (signatureType=2): nenhuma aprovacao manual necessaria.',
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Falha ao liberar allowance on-chain.';

      throw new HttpException(
        {
          success: false,
          message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Post(':id/trading-readiness')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async getTradingReadiness(
    @Param() params: AccountIdParamDto,
    @Body() body: TradingReadinessDto,
  ) {
    const account = await this.accountsService.findOne(params.id);

    if (!account) {
      throw new NotFoundException('Conta nao encontrada.');
    }

    return this.clobService.getTradingReadiness(params.id, {
      side: body.side,
      requiredAmount: body.requiredAmount,
      tokenId: body.tokenId,
    });
  }
}

