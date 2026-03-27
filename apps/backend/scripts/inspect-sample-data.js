const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  try {
    const position = await prisma.position.findFirst({
      select: { tokenId: true, marketId: true, accountId: true },
      orderBy: { openedAt: 'desc' },
    });

    const account = await prisma.account.findFirst({
      select: { id: true, isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    console.log(
      JSON.stringify(
        {
          hasPosition: Boolean(position),
          position,
          hasAccount: Boolean(account),
          account,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

