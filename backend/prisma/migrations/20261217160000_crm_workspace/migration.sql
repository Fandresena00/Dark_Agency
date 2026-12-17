CREATE TYPE "ScriptScope" AS ENUM ('GLOBAL', 'PERSONAL');

CREATE TABLE "CrmScript" (
  "id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "text" TEXT NOT NULL,
  "ownerId" UUID NOT NULL,
  "scope" "ScriptScope" NOT NULL DEFAULT 'PERSONAL',
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "CrmScript_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkShift" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "date" DATE NOT NULL,
  "position" "UserRole" NOT NULL,
  "start" VARCHAR(5) NOT NULL,
  "end" VARCHAR(5) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkShift_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AgencySale" (
  "id" UUID NOT NULL,
  "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "amount" DECIMAL(12,2) NOT NULL,
  "label" VARCHAR(200) NOT NULL,
  "fan" VARCHAR(160) NOT NULL,
  "fanProfileUrl" TEXT,
  "userId" UUID,
  "agentId" UUID NOT NULL,
  "agentName" VARCHAR(160) NOT NULL,
  "agentUsername" VARCHAR(32) NOT NULL,
  "agentRole" "UserRole" NOT NULL,
  "modelId" UUID,
  "mediaId" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgencySale_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CrmScript_ownerId_scope_idx" ON "CrmScript"("ownerId", "scope");
CREATE INDEX "CrmScript_scope_createdAt_idx" ON "CrmScript"("scope", "createdAt");
CREATE INDEX "WorkShift_date_start_idx" ON "WorkShift"("date", "start");
CREATE INDEX "WorkShift_userId_date_idx" ON "WorkShift"("userId", "date");
CREATE INDEX "AgencySale_at_idx" ON "AgencySale"("at");
CREATE INDEX "AgencySale_userId_at_idx" ON "AgencySale"("userId", "at");

ALTER TABLE "CrmScript"
  ADD CONSTRAINT "CrmScript_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkShift"
  ADD CONSTRAINT "WorkShift_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgencySale"
  ADD CONSTRAINT "AgencySale_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AgencySale"
  ADD CONSTRAINT "AgencySale_modelId_fkey"
  FOREIGN KEY ("modelId") REFERENCES "CreatorModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TYPE "PayoutCurrency" AS ENUM ('USDC', 'USDT');
CREATE TYPE "PayoutStatus" AS ENUM ('PENDING', 'PAID', 'FAILED');
CREATE TYPE "MediaKind" AS ENUM ('IMAGE', 'VIDEO');

ALTER TABLE "User"
  ADD COLUMN "walletAddress" VARCHAR(64),
  ADD COLUMN "walletCurrency" "PayoutCurrency" NOT NULL DEFAULT 'USDC',
  ADD COLUMN "autoWithdraw" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "AgencyPayout" (
  "id" UUID NOT NULL,
  "userId" UUID,
  "memberId" UUID NOT NULL,
  "memberName" VARCHAR(160) NOT NULL,
  "memberLogin" VARCHAR(32) NOT NULL,
  "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "amountEur" DECIMAL(12,2) NOT NULL,
  "amountUsd" DECIMAL(12,2) NOT NULL,
  "currency" "PayoutCurrency" NOT NULL,
  "network" VARCHAR(32) NOT NULL DEFAULT 'Solana',
  "address" VARCHAR(64) NOT NULL,
  "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING',
  "txHash" VARCHAR(160),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgencyPayout_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AgencyInvoice" (
  "id" UUID NOT NULL,
  "userId" UUID,
  "memberId" UUID NOT NULL,
  "memberName" VARCHAR(160) NOT NULL,
  "memberLogin" VARCHAR(32) NOT NULL,
  "number" VARCHAR(64) NOT NULL,
  "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "periodStart" TIMESTAMPTZ(6) NOT NULL,
  "periodEnd" TIMESTAMPTZ(6) NOT NULL,
  "lines" JSONB NOT NULL,
  "totalEur" DECIMAL(12,2) NOT NULL,
  "totalUsd" DECIMAL(12,2) NOT NULL,
  "currency" "PayoutCurrency" NOT NULL,
  "address" VARCHAR(64),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgencyInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MediaAsset" (
  "id" UUID NOT NULL,
  "modelId" UUID NOT NULL,
  "ownerId" UUID NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "kind" "MediaKind" NOT NULL,
  "mimeType" VARCHAR(120) NOT NULL,
  "size" INTEGER NOT NULL,
  "content" BYTEA NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AgencyInvoice_number_key" ON "AgencyInvoice"("number");
CREATE UNIQUE INDEX "AgencyInvoice_memberId_periodStart_key" ON "AgencyInvoice"("memberId", "periodStart");
CREATE INDEX "AgencyPayout_memberId_at_idx" ON "AgencyPayout"("memberId", "at");
CREATE INDEX "AgencyPayout_status_at_idx" ON "AgencyPayout"("status", "at");
CREATE INDEX "AgencyInvoice_memberId_at_idx" ON "AgencyInvoice"("memberId", "at");
CREATE INDEX "MediaAsset_modelId_createdAt_idx" ON "MediaAsset"("modelId", "createdAt");
CREATE INDEX "MediaAsset_ownerId_createdAt_idx" ON "MediaAsset"("ownerId", "createdAt");

ALTER TABLE "AgencyPayout"
  ADD CONSTRAINT "AgencyPayout_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AgencyInvoice"
  ADD CONSTRAINT "AgencyInvoice_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MediaAsset"
  ADD CONSTRAINT "MediaAsset_modelId_fkey"
  FOREIGN KEY ("modelId") REFERENCES "CreatorModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MediaAsset"
  ADD CONSTRAINT "MediaAsset_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;