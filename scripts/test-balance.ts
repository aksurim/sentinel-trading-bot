import { ClobClient } from '@polymarket/clob-client';
import { Wallet } from 'ethers';
import * as dotenv from 'dotenv';

dotenv.config();

function readRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Variavel obrigatoria ausente: ${name}`);
  }

  return value;
}

async function main(): Promise<void> {
  const privateKey = readRequiredEnv('POLY_PRIVATE_KEY_1');
  const clobHost = readRequiredEnv('CLOB_HOST');
  const walletAddress = readRequiredEnv('POLY_WALLET_ADDRESS_1');

  const signer = new Wallet(privateKey);

  // Testar com L2 padrao (createOrDeriveApiKey)
  const clientL1 = new ClobClient(clobHost, 137, signer);

  const creds = await clientL1.createOrDeriveApiKey();
  console.log('L2 creds derivadas:');
  console.log(`  apiKey: ${creds.key ? 'OBTIDO' : 'NULO'}`);
  console.log(`  secret: ${creds.secret ? 'OBTIDO' : 'NULO'}`);
  console.log(`  passphrase: ${creds.passphrase ? 'OBTIDO' : 'NULO'}`);

  // Agora testar getBalanceAllowance com essas credenciais
  const clientL2 = new ClobClient(
    clobHost,
    137,
    signer,
    { key: creds.key, secret: creds.secret, passphrase: creds.passphrase },
    2,
    walletAddress,
  );

  await clientL2.updateBalanceAllowance({
    asset_type: 'COLLATERAL' as never,
  });

  const balance = await clientL2.getBalanceAllowance({
    asset_type: 'COLLATERAL',
  });

  console.log(`Balance result: ${JSON.stringify(balance)}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});


