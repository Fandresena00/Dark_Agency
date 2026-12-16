CREATE TABLE "CreatorModel" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "languages" TEXT,
  "availability" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "CreatorModel_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CreatorModel_name_key" ON "CreatorModel"("name");

ALTER TABLE "SocialMedia" ADD COLUMN "modelId" UUID;
CREATE UNIQUE INDEX "SocialMedia_modelId_key" ON "SocialMedia"("modelId");
ALTER TABLE "SocialMedia"
  ADD CONSTRAINT "SocialMedia_modelId_fkey"
  FOREIGN KEY ("modelId") REFERENCES "CreatorModel"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
