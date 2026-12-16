CREATE UNIQUE INDEX "DocumentChunk_id_contentId_key" ON "DocumentChunk" ("id", "contentId");

CREATE TABLE "DocumentGraph" (
  "contentId" TEXT PRIMARY KEY REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "fingerprint" TEXT NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "DocumentGraphObservation" (
  "id" TEXT PRIMARY KEY,
  "contentId" TEXT NOT NULL REFERENCES "DocumentGraph"("contentId") ON DELETE CASCADE ON UPDATE CASCADE,
  "chunkId" TEXT NOT NULL,
  "sourceDigest" TEXT NOT NULL,
  "quote" TEXT NOT NULL,
  "subjectKey" TEXT NOT NULL,
  "subjectName" TEXT NOT NULL,
  "subjectKind" TEXT NOT NULL,
  "relation" TEXT,
  "objectKey" TEXT,
  "objectName" TEXT,
  "objectKind" TEXT,
  CONSTRAINT "DocumentGraphObservation_chunkId_contentId_fkey"
    FOREIGN KEY ("chunkId", "contentId") REFERENCES "DocumentChunk"("id", "contentId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "DocumentGraphObservation_edge_check" CHECK (
    ("objectKey" IS NULL AND "objectName" IS NULL AND "objectKind" IS NULL AND "relation" IS NULL)
    OR ("objectKey" IS NOT NULL AND "objectName" IS NOT NULL AND "objectKind" IS NOT NULL AND "relation" IS NOT NULL AND "subjectKey" <> "objectKey")
  )
);
CREATE INDEX "DocumentGraphObservation_contentId_idx" ON "DocumentGraphObservation" ("contentId");
CREATE INDEX "DocumentGraphObservation_chunkId_contentId_idx" ON "DocumentGraphObservation" ("chunkId", "contentId");
