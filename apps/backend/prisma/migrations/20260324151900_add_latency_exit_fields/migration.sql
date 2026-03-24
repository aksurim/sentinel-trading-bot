-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "btcPriceAtEntry" DECIMAL(65,30),
ADD COLUMN     "btcPriceAtExit" DECIMAL(65,30),
ADD COLUMN     "entryLagMs" INTEGER,
ADD COLUMN     "exitPrice" DECIMAL(65,30),
ADD COLUMN     "exitType" TEXT,
ADD COLUMN     "exitedAt" TIMESTAMP(3),
ADD COLUMN     "oracleEstimated" DECIMAL(65,30);
