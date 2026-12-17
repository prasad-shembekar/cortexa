ALTER TABLE "ResearchRun" ADD COLUMN "traceParent" TEXT;
ALTER TABLE "ResearchRun" ADD CONSTRAINT "ResearchRun_traceParent_check"
  CHECK ("traceParent" IS NULL OR "traceParent" ~ '^00-[a-f0-9]{32}-[a-f0-9]{16}-0[01]$');
