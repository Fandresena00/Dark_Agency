CREATE TABLE "TelegramAccount" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "phoneNumber" TEXT NOT NULL,
  "telegramUserId" TEXT,
  "sessionEncrypted" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "TelegramAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TelegramAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TelegramAccount_userId_key" ON "TelegramAccount"("userId");