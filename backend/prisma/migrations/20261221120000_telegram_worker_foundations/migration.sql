-- Additive Telegram Worker foundations. Existing Telegram sessions and queue
-- assignments remain untouched.
CREATE TYPE "TelegramSyncStatus" AS ENUM (
  'DISCONNECTED',
  'CONNECTING',
  'SYNCING',
  'READY',
  'DEGRADED',
  'AUTH_REQUIRED'
);

CREATE TYPE "TelegramConversationKind" AS ENUM (
  'USER',
  'GROUP',
  'CHANNEL',
  'UNKNOWN'
);

CREATE TYPE "TelegramOutboundMessageStatus" AS ENUM (
  'PENDING',
  'SENDING',
  'SENT',
  'FAILED'
);

CREATE TABLE "TelegramAccountSync" (
  "socialMediaId" UUID NOT NULL,
  "status" "TelegramSyncStatus" NOT NULL DEFAULT 'DISCONNECTED',
  "lastConnectedAt" TIMESTAMPTZ(6),
  "lastDisconnectedAt" TIMESTAMPTZ(6),
  "lastSuccessfulSyncAt" TIMESTAMPTZ(6),
  "lastUpdateAt" TIMESTAMPTZ(6),
  "lastError" TEXT,
  "lastErrorAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "TelegramAccountSync_pkey" PRIMARY KEY ("socialMediaId"),
  CONSTRAINT "TelegramAccountSync_socialMediaId_fkey"
    FOREIGN KEY ("socialMediaId") REFERENCES "SocialMedia"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TelegramConversation" (
  "id" UUID NOT NULL,
  "socialMediaId" UUID NOT NULL,
  "telegramPeerId" VARCHAR(100) NOT NULL,
  "title" TEXT,
  "username" TEXT,
  "kind" "TelegramConversationKind" NOT NULL DEFAULT 'UNKNOWN',
  "lastTelegramMessageId" INTEGER,
  "lastMessageAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "TelegramConversation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TelegramConversation_socialMediaId_fkey"
    FOREIGN KEY ("socialMediaId") REFERENCES "SocialMedia"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TelegramMessage" (
  "id" UUID NOT NULL,
  "conversationId" UUID NOT NULL,
  "telegramMessageId" INTEGER NOT NULL,
  "senderTelegramId" TEXT,
  "outgoing" BOOLEAN NOT NULL DEFAULT false,
  "text" TEXT NOT NULL DEFAULT '',
  "sentAt" TIMESTAMPTZ(6) NOT NULL,
  "editedAt" TIMESTAMPTZ(6),
  "deletedAt" TIMESTAMPTZ(6),
  "replyToTelegramMessageId" INTEGER,
  "mediaType" VARCHAR(32),
  "mediaMimeType" VARCHAR(120),
  "rawMetadata" JSONB,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "TelegramMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TelegramMessage_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "TelegramConversation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TelegramOutboundMessage" (
  "id" UUID NOT NULL,
  "socialMediaId" UUID NOT NULL,
  "conversationId" UUID NOT NULL,
  "clientRequestId" VARCHAR(100) NOT NULL,
  "text" TEXT NOT NULL,
  "status" "TelegramOutboundMessageStatus" NOT NULL DEFAULT 'PENDING',
  "telegramMessageId" INTEGER,
  "failureReason" TEXT,
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "lastAttemptAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "TelegramOutboundMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TelegramOutboundMessage_socialMediaId_fkey"
    FOREIGN KEY ("socialMediaId") REFERENCES "SocialMedia"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TelegramOutboundMessage_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "TelegramConversation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TelegramAccountSync_status_updatedAt_idx"
  ON "TelegramAccountSync"("status", "updatedAt");
CREATE UNIQUE INDEX "TelegramConversation_socialMediaId_telegramPeerId_key"
  ON "TelegramConversation"("socialMediaId", "telegramPeerId");
CREATE INDEX "TelegramConversation_socialMediaId_lastMessageAt_idx"
  ON "TelegramConversation"("socialMediaId", "lastMessageAt");
CREATE UNIQUE INDEX "TelegramMessage_conversationId_telegramMessageId_key"
  ON "TelegramMessage"("conversationId", "telegramMessageId");
CREATE INDEX "TelegramMessage_conversationId_sentAt_telegramMessageId_idx"
  ON "TelegramMessage"("conversationId", "sentAt", "telegramMessageId");
CREATE INDEX "TelegramMessage_deletedAt_idx" ON "TelegramMessage"("deletedAt");
CREATE UNIQUE INDEX "TelegramOutboundMessage_socialMediaId_clientRequestId_key"
  ON "TelegramOutboundMessage"("socialMediaId", "clientRequestId");
CREATE INDEX "TelegramOutboundMessage_status_createdAt_idx"
  ON "TelegramOutboundMessage"("status", "createdAt");
CREATE INDEX "TelegramOutboundMessage_conversationId_createdAt_idx"
  ON "TelegramOutboundMessage"("conversationId", "createdAt");
