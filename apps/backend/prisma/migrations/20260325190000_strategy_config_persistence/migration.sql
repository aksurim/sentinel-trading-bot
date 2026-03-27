-- Evolucao AccountStrategy para persistencia por conta + estrategia (+ marketKey opcional)
ALTER TABLE "AccountStrategy"
  ADD COLUMN "marketKey" TEXT,
  ADD COLUMN "minConfidence" DOUBLE PRECISION,
  ADD COLUMN "maxPositionUsdc" DOUBLE PRECISION,
  ADD COLUMN "maxDailyLossUsdc" DOUBLE PRECISION,
  ADD COLUMN "maxOpenPositions" INTEGER,
  ADD COLUMN "arbMinProfitPct" DOUBLE PRECISION,
  ADD COLUMN "exitStopGainPrice" DOUBLE PRECISION,
  ADD COLUMN "exitStopGainDelta" DOUBLE PRECISION,
  ADD COLUMN "exitStopLossDelta" DOUBLE PRECISION,
  ADD COLUMN "exitBtcReversalPct" DOUBLE PRECISION,
  ADD COLUMN "exitMinSecondsRemaining" INTEGER,
  ADD COLUMN "extraConfig" JSONB;

ALTER TABLE "AccountStrategy"
  ALTER COLUMN "config" SET DEFAULT '{}'::jsonb;

UPDATE "AccountStrategy"
SET "config" = '{}'::jsonb
WHERE "config" IS NULL;

CREATE INDEX IF NOT EXISTS "AccountStrategy_accountId_strategyId_idx"
  ON "AccountStrategy"("accountId", "strategyId");

CREATE INDEX IF NOT EXISTS "AccountStrategy_accountId_strategyId_marketKey_idx"
  ON "AccountStrategy"("accountId", "strategyId", "marketKey");

-- Para suportar marketKey nulo sem duplicidade
CREATE UNIQUE INDEX IF NOT EXISTS "AccountStrategy_unique_without_marketKey"
  ON "AccountStrategy"("accountId", "strategyId")
  WHERE "marketKey" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "AccountStrategy_unique_with_marketKey"
  ON "AccountStrategy"("accountId", "strategyId", "marketKey")
  WHERE "marketKey" IS NOT NULL;

