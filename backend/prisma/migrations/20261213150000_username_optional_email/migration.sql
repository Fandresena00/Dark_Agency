ALTER TABLE "User"
  ADD COLUMN "username" TEXT;

UPDATE "User"
SET "username" = 'legacy_' || replace("id"::text, '-', '')
WHERE "username" IS NULL;

ALTER TABLE "User"
  ALTER COLUMN "username" SET NOT NULL,
  ALTER COLUMN "email" DROP NOT NULL;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");