-- AlterTable
ALTER TABLE "FiscalConfig"
  ADD COLUMN "name" TEXT NOT NULL DEFAULT 'Perfil Principal',
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "certPem" TEXT,
  ADD COLUMN "encryptedKeyPem" TEXT,
  ADD COLUMN "pendingKeyEnc" TEXT,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Mark existing default profile as active
UPDATE "FiscalConfig" SET "isActive" = true WHERE "id" = 'default';

-- CreateIndex
CREATE INDEX "FiscalConfig_isActive_idx" ON "FiscalConfig"("isActive");
