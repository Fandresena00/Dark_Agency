CREATE TYPE "PpvOrderStatus" AS ENUM ('PENDING', 'PAID', 'EXPIRED', 'CANCELLED');
CREATE TYPE "PaymentProvider" AS ENUM ('NOWPAYMENTS');
CREATE TYPE "PaymentStatus" AS ENUM ('WAITING', 'CONFIRMING', 'CONFIRMED', 'SENDING', 'PARTIALLY_PAID', 'FINISHED', 'FAILED', 'REFUNDED', 'EXPIRED', 'LEGACY_UNASSIGNED');
CREATE TYPE "PaymentSyncRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

CREATE TABLE "PpvMediaPrice" (
  "id" UUID NOT NULL, "mediaId" UUID NOT NULL, "chatterId" UUID NOT NULL,
  "priceUsd" DECIMAL(18,8) NOT NULL, "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "PpvMediaPrice_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PpvOrder" (
  "id" UUID NOT NULL, "socialMediaId" UUID NOT NULL, "conversationId" UUID NOT NULL,
  "mediaId" UUID NOT NULL, "chatterId" UUID NOT NULL, "priceUsd" DECIMAL(18,8) NOT NULL,
  "status" "PpvOrderStatus" NOT NULL DEFAULT 'PENDING', "customerDisplayName" VARCHAR(255), "unlockedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "PpvOrder_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Payment" (
  "id" UUID NOT NULL, "orderId" UUID, "provider" "PaymentProvider" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'WAITING', "providerInvoiceId" VARCHAR(128), "providerPaymentId" VARCHAR(128),
  "invoiceUrl" TEXT, "amountUsd" DECIMAL(18,8) NOT NULL, "cryptoCurrency" VARCHAR(32), "cryptoPaid" DECIMAL(36,18),
  "netReceivedAmount" DECIMAL(36,18), "netReceivedCurrency" VARCHAR(32), "transactionHash" VARCHAR(255),
  "providerCreatedAt" TIMESTAMPTZ(6), "providerUpdatedAt" TIMESTAMPTZ(6), "expiresAt" TIMESTAMPTZ(6),
  "isHistoricalImport" BOOLEAN NOT NULL DEFAULT false, "originalPayload" JSONB,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PaymentWebhookEvent" (
  "id" UUID NOT NULL, "provider" "PaymentProvider" NOT NULL, "payloadHash" CHAR(64) NOT NULL,
  "providerPaymentId" VARCHAR(128), "payload" JSONB NOT NULL, "signature" TEXT, "processedAt" TIMESTAMPTZ(6),
  "processingError" TEXT, "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "paymentId" UUID,
  CONSTRAINT "PaymentWebhookEvent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PpvSaleLedger" (
  "id" UUID NOT NULL, "orderId" UUID NOT NULL, "paymentId" UUID NOT NULL, "chatterId" UUID NOT NULL,
  "grossUsd" DECIMAL(18,8) NOT NULL, "netReceivedAmount" DECIMAL(36,18), "netReceivedCurrency" VARCHAR(32),
  "occurredAt" TIMESTAMPTZ(6) NOT NULL, "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PpvSaleLedger_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PaymentSyncRun" (
  "id" UUID NOT NULL, "provider" "PaymentProvider" NOT NULL, "kind" VARCHAR(40) NOT NULL,
  "status" "PaymentSyncRunStatus" NOT NULL DEFAULT 'RUNNING', "windowStart" TIMESTAMPTZ(6) NOT NULL, "windowEnd" TIMESTAMPTZ(6) NOT NULL,
  "currentPage" INTEGER NOT NULL DEFAULT 0, "importedCount" INTEGER NOT NULL DEFAULT 0, "lastError" TEXT, "completedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "PaymentSyncRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PpvMediaPrice_mediaId_chatterId_key" ON "PpvMediaPrice"("mediaId", "chatterId");
CREATE INDEX "PpvMediaPrice_chatterId_isActive_idx" ON "PpvMediaPrice"("chatterId", "isActive");
CREATE INDEX "PpvOrder_chatterId_createdAt_idx" ON "PpvOrder"("chatterId", "createdAt");
CREATE INDEX "PpvOrder_conversationId_createdAt_idx" ON "PpvOrder"("conversationId", "createdAt");
CREATE INDEX "PpvOrder_socialMediaId_status_createdAt_idx" ON "PpvOrder"("socialMediaId", "status", "createdAt");
CREATE UNIQUE INDEX "Payment_providerPaymentId_key" ON "Payment"("providerPaymentId");
CREATE UNIQUE INDEX "Payment_provider_providerInvoiceId_key" ON "Payment"("provider", "providerInvoiceId");
CREATE INDEX "Payment_orderId_createdAt_idx" ON "Payment"("orderId", "createdAt");
CREATE INDEX "Payment_provider_status_providerCreatedAt_idx" ON "Payment"("provider", "status", "providerCreatedAt");
CREATE INDEX "Payment_isHistoricalImport_createdAt_idx" ON "Payment"("isHistoricalImport", "createdAt");
CREATE UNIQUE INDEX "PaymentWebhookEvent_payloadHash_key" ON "PaymentWebhookEvent"("payloadHash");
CREATE INDEX "PaymentWebhookEvent_providerPaymentId_createdAt_idx" ON "PaymentWebhookEvent"("providerPaymentId", "createdAt");
CREATE INDEX "PaymentWebhookEvent_processedAt_idx" ON "PaymentWebhookEvent"("processedAt");
CREATE UNIQUE INDEX "PpvSaleLedger_orderId_key" ON "PpvSaleLedger"("orderId");
CREATE UNIQUE INDEX "PpvSaleLedger_paymentId_key" ON "PpvSaleLedger"("paymentId");
CREATE INDEX "PpvSaleLedger_chatterId_occurredAt_idx" ON "PpvSaleLedger"("chatterId", "occurredAt");
CREATE INDEX "PpvSaleLedger_occurredAt_idx" ON "PpvSaleLedger"("occurredAt");
CREATE INDEX "PaymentSyncRun_provider_kind_status_windowStart_idx" ON "PaymentSyncRun"("provider", "kind", "status", "windowStart");

ALTER TABLE "PpvMediaPrice" ADD CONSTRAINT "PpvMediaPrice_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PpvMediaPrice" ADD CONSTRAINT "PpvMediaPrice_chatterId_fkey" FOREIGN KEY ("chatterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PpvOrder" ADD CONSTRAINT "PpvOrder_socialMediaId_fkey" FOREIGN KEY ("socialMediaId") REFERENCES "SocialMedia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PpvOrder" ADD CONSTRAINT "PpvOrder_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "TelegramConversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PpvOrder" ADD CONSTRAINT "PpvOrder_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PpvOrder" ADD CONSTRAINT "PpvOrder_chatterId_fkey" FOREIGN KEY ("chatterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PpvOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentWebhookEvent" ADD CONSTRAINT "PaymentWebhookEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PpvSaleLedger" ADD CONSTRAINT "PpvSaleLedger_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PpvOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PpvSaleLedger" ADD CONSTRAINT "PpvSaleLedger_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PpvSaleLedger" ADD CONSTRAINT "PpvSaleLedger_chatterId_fkey" FOREIGN KEY ("chatterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
