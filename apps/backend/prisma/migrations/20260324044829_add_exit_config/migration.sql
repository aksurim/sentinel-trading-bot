-- CreateTable
CREATE TABLE "ExitConfig" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "stopGainTokenPrice" DOUBLE PRECISION NOT NULL DEFAULT 0.85,
    "stopGainPerShare" DOUBLE PRECISION NOT NULL DEFAULT 0.30,
    "stopLossBtcReversion" DOUBLE PRECISION NOT NULL DEFAULT 0.20,
    "stopLossPerShare" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "minTimeBeforeExit" INTEGER NOT NULL DEFAULT 60,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "ExitConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExitConfig_accountId_key" ON "ExitConfig"("accountId");

-- AddForeignKey
ALTER TABLE "ExitConfig" ADD CONSTRAINT "ExitConfig_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
