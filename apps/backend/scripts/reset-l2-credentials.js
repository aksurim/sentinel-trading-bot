const { PrismaClient } = require("@prisma/client");

const ACCOUNT_ID = "cmn22gvm100006k9zc6edz0oq";

async function main() {
  const prisma = new PrismaClient();

  try {
    const updateResult = await prisma.account.updateMany({
      where: { id: ACCOUNT_ID },
      data: {
        encryptedApiKey: null,
        encryptedSecret: null,
        encryptedPassphrase: null,
        apiKeyDerivedAt: null,
      },
    });

    const rows = await prisma.$queryRawUnsafe(
      `SELECT id,
        CASE WHEN "encryptedApiKey" IS NULL THEN 'NULO' ELSE 'PREENCHIDO' END as "apiKey",
        CASE WHEN "encryptedSecret" IS NULL THEN 'NULO' ELSE 'PREENCHIDO' END as secret,
        CASE WHEN "encryptedPassphrase" IS NULL THEN 'NULO' ELSE 'PREENCHIDO' END as passphrase
      FROM "Account"
      WHERE id = '${ACCOUNT_ID}';`,
    );

    console.log(JSON.stringify({ updateCount: updateResult.count, rows }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

