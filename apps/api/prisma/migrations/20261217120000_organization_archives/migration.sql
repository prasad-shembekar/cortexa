ALTER TABLE "PersonalArchive" ADD COLUMN "id" TEXT, ADD COLUMN "organizationId" TEXT;
UPDATE "PersonalArchive" SET "id" = 'personal:' || "userId";
ALTER TABLE "PersonalArchive" DROP CONSTRAINT "PersonalArchive_pkey";
ALTER TABLE "PersonalArchive" ALTER COLUMN "id" SET NOT NULL,
  ADD CONSTRAINT "PersonalArchive_pkey" PRIMARY KEY ("id"),
  ADD CONSTRAINT "PersonalArchive_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "PersonalArchive_personalUser_key"
  ON "PersonalArchive" ("userId") WHERE "organizationId" IS NULL;
CREATE UNIQUE INDEX "PersonalArchive_organizationId_userId_key"
  ON "PersonalArchive" ("organizationId", "userId");
CREATE INDEX "PersonalArchive_userId_idx" ON "PersonalArchive" ("userId");
