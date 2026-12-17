CREATE TABLE "TelegramQueueEntry" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "socialMediaId" UUID NOT NULL,
  "peerId" VARCHAR(100) NOT NULL,
  "isPinned" BOOLEAN NOT NULL DEFAULT false,
  "lastActivityAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TelegramQueueEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TelegramQueueEntry_socialMediaId_peerId_key"
  ON "TelegramQueueEntry"("socialMediaId", "peerId");
CREATE INDEX "TelegramQueueEntry_userId_lastActivityAt_idx"
  ON "TelegramQueueEntry"("userId", "lastActivityAt");
CREATE INDEX "TelegramQueueEntry_userId_isPinned_idx"
  ON "TelegramQueueEntry"("userId", "isPinned");

ALTER TABLE "TelegramQueueEntry"
  ADD CONSTRAINT "TelegramQueueEntry_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramQueueEntry"
  ADD CONSTRAINT "TelegramQueueEntry_socialMediaId_fkey"
  FOREIGN KEY ("socialMediaId") REFERENCES "SocialMedia"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;