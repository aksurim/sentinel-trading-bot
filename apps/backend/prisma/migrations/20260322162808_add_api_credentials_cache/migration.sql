-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "apiKeyDerivedAt" TIMESTAMP(3),
ADD COLUMN     "encryptedApiKey" TEXT,
ADD COLUMN     "encryptedPassphrase" TEXT,
ADD COLUMN     "encryptedSecret" TEXT;
