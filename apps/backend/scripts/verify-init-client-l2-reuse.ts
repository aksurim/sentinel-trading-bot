import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { ClobService } from '../src/polymarket/clob.service';

function readAccountIdFromArgs(): string {
  const fromArg = process.argv[2];
  if (typeof fromArg === 'string' && fromArg.trim().length > 0) {
    return fromArg.trim();
  }

  return 'cmn22gvm100006k9zc6edz0oq';
}

async function readDerivedAt(prisma: PrismaService, accountId: string): Promise<string> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { apiKeyDerivedAt: true },
  });

  if (!account) {
    throw new Error('Conta nao encontrada para verificacao do initClient.');
  }

  return account.apiKeyDerivedAt ? account.apiKeyDerivedAt.toISOString() : 'NULO';
}

async function main(): Promise<void> {
  const accountId = readAccountIdFromArgs();
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  try {
    const clobService = app.get(ClobService);
    const prismaService = app.get(PrismaService);

    const derivedAtBefore = await readDerivedAt(prismaService, accountId);
    const firstClient = await clobService.initClient(accountId);
    const derivedAtAfterFirst = await readDerivedAt(prismaService, accountId);
    const secondClient = await clobService.initClient(accountId);
    const derivedAtAfterSecond = await readDerivedAt(prismaService, accountId);

    console.log(`account_id=${accountId}`);
    console.log(`derived_at_before=${derivedAtBefore}`);
    console.log(`derived_at_after_first=${derivedAtAfterFirst}`);
    console.log(`derived_at_after_second=${derivedAtAfterSecond}`);
    console.log(`same_client_instance=${firstClient === secondClient}`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido na verificacao.';
  console.error(`verification_error=${message}`);
  process.exit(1);
});

