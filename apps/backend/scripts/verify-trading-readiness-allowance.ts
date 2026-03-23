import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import {
  BalanceAllowanceView,
  ClobService,
  GetBalanceAllowanceParams,
} from '../src/polymarket/clob.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const clobService = app.get(ClobService);
    const originalGetBalanceAllowance = clobService.getBalanceAllowance.bind(clobService);

    clobService.getBalanceAllowance = async (
      accountId: string,
      params: GetBalanceAllowanceParams,
    ): Promise<BalanceAllowanceView> => {
      if (!accountId.trim()) {
        throw new Error('accountId vazio no mock de verificacao.');
      }

      return {
        assetType: params.assetType,
        tokenId: params.tokenId,
        balance: '500000000',
        allowance: '1000',
      };
    };

    const readinessBuy = await clobService.getTradingReadiness('mock-account', {
      side: 'BUY',
      requiredAmount: '5000',
    });

    const readinessSell = await clobService.getTradingReadiness('mock-account', {
      side: 'SELL',
      tokenId: '123',
      requiredAmount: '2000',
    });

    clobService.getBalanceAllowance = originalGetBalanceAllowance;

    console.log(`buy_status=${readinessBuy.status}`);
    console.log(`buy_reason=${readinessBuy.reason ?? ''}`);
    console.log(`sell_status=${readinessSell.status}`);
    console.log(`sell_reason=${readinessSell.reason ?? ''}`);
    console.log(`buy_asset_type=${readinessBuy.assetType}`);
    console.log(`sell_asset_type=${readinessSell.assetType}`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido na verificacao.';
  console.error(`verification_error=${message}`);
  process.exitCode = 1;
});

