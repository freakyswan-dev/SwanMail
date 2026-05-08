-- AlterTable
ALTER TABLE "Domain" ADD COLUMN "verificationRecords" JSONB NOT NULL DEFAULT '[]';
