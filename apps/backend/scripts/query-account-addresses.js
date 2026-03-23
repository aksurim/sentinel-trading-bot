const { PrismaClient } = require("@prisma/client");

function getEnvValue(path, key) {
  const fs = require("node:fs");
  if (!fs.existsSync(path)) return null;
  const lines = fs.readFileSync(path, "utf8").split(/\r?\n/);
  for (const line of lines) {
    if (line.startsWith(`${key}=`)) return line.slice(key.length + 1).trim();
  }
  return null;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.$queryRawUnsafe(
      'SELECT id, name, "walletAddress", "signerAddress", "signatureType", "isActive" FROM "Account" ORDER BY "createdAt";'
    );

    const rootEnvPath = require("node:path").resolve(__dirname, "..", "..", "..", ".env");
    const envWallet = (getEnvValue(rootEnvPath, "POLY_WALLET_ADDRESS_1") || "").toLowerCase();
    const hasEnvWallet = rows.some((row) => String(row.walletAddress || "").toLowerCase() === envWallet);

    console.log(JSON.stringify({ rows, envWallet, hasEnvWallet }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});


