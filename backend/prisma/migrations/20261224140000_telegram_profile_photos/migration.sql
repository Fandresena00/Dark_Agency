CREATE TYPE "TelegramPhotoStatus" AS ENUM ('PENDING', 'AVAILABLE', 'NOT_AVAILABLE', 'FAILED');

ALTER TABLE "SocialMedia"
  ADD COLUMN "telegramPhotoContent" BYTEA,
  ADD COLUMN "telegramPhotoMimeType" VARCHAR(120),
  ADD COLUMN "telegramPhotoHash" VARCHAR(128),
  ADD COLUMN "telegramPhotoStatus" "TelegramPhotoStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "telegramPhotoFetchedAt" TIMESTAMPTZ(6);

ALTER TABLE "TelegramConversation"
  ADD COLUMN "telegramPhotoContent" BYTEA,
  ADD COLUMN "telegramPhotoMimeType" VARCHAR(120),
  ADD COLUMN "telegramPhotoHash" VARCHAR(128),
  ADD COLUMN "telegramPhotoStatus" "TelegramPhotoStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "telegramPhotoFetchedAt" TIMESTAMPTZ(6);

CREATE INDEX "TelegramConversation_telegramPhotoStatus_telegramPhotoFetchedAt_idx"
  ON "TelegramConversation"("telegramPhotoStatus", "telegramPhotoFetchedAt");
