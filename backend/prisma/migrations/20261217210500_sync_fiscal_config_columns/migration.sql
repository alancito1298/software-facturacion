-- Ensure FiscalConfig columns match schema.prisma
ALTER TABLE "FiscalConfig"
  ADD COLUMN IF NOT EXISTS "certPath" TEXT,
  ADD COLUMN IF NOT EXISTS "keyPath" TEXT,
  ADD COLUMN IF NOT EXISTS "certSubject" TEXT,
  ADD COLUMN IF NOT EXISTS "certExpiresAt" TIMESTAMP(3);

-- Clean up orphaned objects from previous schema experiment
DROP TABLE IF EXISTS "ArcaCredential";
DROP TYPE IF EXISTS "ArcaCredentialStatus";
