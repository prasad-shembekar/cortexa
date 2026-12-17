ALTER TABLE "Attachment" ADD COLUMN "restoredDigest" TEXT;

CREATE TABLE "ContentVersionFile" (
  "versionId" TEXT NOT NULL,
  "attachmentId" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "extension" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "digest" TEXT NOT NULL,
  "quarantinedAt" TIMESTAMP(3),
  CONSTRAINT "ContentVersionFile_pkey" PRIMARY KEY ("versionId", "attachmentId"),
  CONSTRAINT "ContentVersionFile_versionId_fkey"
    FOREIGN KEY ("versionId") REFERENCES "ContentVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ContentVersionFile_storageKey_idx" ON "ContentVersionFile"("storageKey");
