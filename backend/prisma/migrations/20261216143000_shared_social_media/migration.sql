CREATE TYPE "SocialPlatform" AS ENUM ('TELEGRAM');

ALTER TABLE "TelegramAccount" RENAME TO "SocialMedia";
ALTER TABLE "SocialMedia" RENAME COLUMN "userId" TO "addedById";
ALTER TABLE "SocialMedia" RENAME CONSTRAINT "TelegramAccount_pkey" TO "SocialMedia_pkey";
ALTER TABLE "SocialMedia" RENAME CONSTRAINT "TelegramAccount_userId_fkey" TO "SocialMedia_addedById_fkey";
DROP INDEX "TelegramAccount_userId_key";

ALTER TABLE "SocialMedia"
  ADD COLUMN "platform" "SocialPlatform" NOT NULL DEFAULT 'TELEGRAM',
  ADD COLUMN "displayName" TEXT,
  ADD COLUMN "restrictedAccess" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "SocialMedia_platform_idx" ON "SocialMedia"("platform");
CREATE INDEX "SocialMedia_addedById_idx" ON "SocialMedia"("addedById");
CREATE UNIQUE INDEX "SocialMedia_platform_telegramUserId_key"
  ON "SocialMedia"("platform", "telegramUserId");

CREATE TABLE "SocialMediaAccess" (
  "socialMediaId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "grantedById" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SocialMediaAccess_pkey" PRIMARY KEY ("socialMediaId", "userId"),
  CONSTRAINT "SocialMediaAccess_socialMediaId_fkey" FOREIGN KEY ("socialMediaId") REFERENCES "SocialMedia"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SocialMediaAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SocialMediaAccess_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SocialMediaAccess_userId_idx" ON "SocialMediaAccess"("userId");