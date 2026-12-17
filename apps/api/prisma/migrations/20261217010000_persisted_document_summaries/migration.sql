CREATE TYPE "DocumentSummaryStyle" AS ENUM ('OVERVIEW', 'BRIEF', 'ACTIONS');
CREATE TABLE "DocumentSummary" (
  "contentId" TEXT PRIMARY KEY REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "answer" TEXT,
  "style" "DocumentSummaryStyle" NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
