const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();

(async () => {
  const since = new Date(Date.now() - 30 * 60 * 1000); // últimos 30 min
  const rows = await p.botLog.findMany({
    where: { createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { createdAt: true, level: true, message: true, metadata: true }
  });

  const keys = {
    analise: 0,
    sinalPublicado: 0,
    botOff: 0,
    dryRun: 0,
    rejeitado: 0
  };

  for (const r of rows) {
    const msg = String(r.message || "");
    if (msg.includes("Análise btc5min concluída")) keys.analise++;
    if (msg.includes("Sinal publicado")) keys.sinalPublicado++;
    if (msg.includes("[BOT_OFF]")) keys.botOff++;
    if (msg.includes("[DRY_RUN]")) keys.dryRun++;
    if (msg.includes("Sinal rejeitado")) keys.rejeitado++;
  }

  console.log("=== RESUMO 30 MIN ===");
  console.log(keys);

  console.log("\n=== ULTIMOS 40 EVENTOS RELEVANTES ===");
  const relevant = rows.filter((r) => {
    const msg = String(r.message || "");
    return (
      msg.includes("Análise btc5min concluída") ||
      msg.includes("Sinal publicado") ||
      msg.includes("[BOT_OFF]") ||
      msg.includes("[DRY_RUN]") ||
      msg.includes("Sinal rejeitado")
    );
  }).slice(0, 40);

  for (const r of relevant) {
    console.log(`${r.createdAt.toISOString()} | ${r.level} | ${r.message}`);
  }
})()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await p.$disconnect(); });
