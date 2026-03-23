import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { AssetType, ClobClient } from '@polymarket/clob-client';
import { Wallet } from 'ethers';

function loadRootEnv(): void {
  const envPath = resolve(__dirname, '..', '..', '..', '.env');
  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const separatorIndex = line.indexOf('=');
    if (separatorIndex < 1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1);

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function readRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Variavel obrigatoria ausente: ${name}`);
  }

  return value;
}

async function main(): Promise<void> {
  loadRootEnv();

  const signer = new Wallet(readRequiredEnv('POLY_PRIVATE_KEY_1'));

  const clientL1 = new ClobClient(readRequiredEnv('CLOB_HOST'), 137, signer);

  const creds = await clientL1.createOrDeriveApiKey();
  console.log('L2 creds derivadas:');
  console.log(`  apiKey: ${creds.key ? 'OBTIDO' : 'NULO'}`);
  console.log(`  secret: ${creds.secret ? 'OBTIDO' : 'NULO'}`);
  console.log(`  passphrase: ${creds.passphrase ? 'OBTIDO' : 'NULO'}`);

  const clientL2 = new ClobClient(
    readRequiredEnv('CLOB_HOST'),
    137,
    signer,
    { key: creds.key, secret: creds.secret, passphrase: creds.passphrase },
    2,
    readRequiredEnv('POLY_WALLET_ADDRESS_1'),
  );

  await clientL2.updateBalanceAllowance({
    asset_type: AssetType.COLLATERAL,
  });

  const balance = await clientL2.getBalanceAllowance({
    asset_type: AssetType.COLLATERAL,
  });

  console.log(`Balance result: ${JSON.stringify(balance)}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});



