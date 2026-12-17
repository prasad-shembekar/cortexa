CREATE TYPE "WorkspaceActivityKind" AS ENUM (
  'CONTENT_CREATED', 'CONTENT_EDITED', 'CONTENT_MOVED', 'CONTENT_ARCHIVED',
  'CONTENT_UNARCHIVED', 'CONTENT_TRASHED', 'CONTENT_RESTORED', 'COMMENT_ADDED',
  'COMMENT_EDITED', 'COMMENT_REMOVED', 'ATTACHMENT_ADDED', 'ATTACHMENT_REMOVED'
);

CREATE TABLE "WorkspaceActivity" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "kind" "WorkspaceActivityKind" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkspaceActivity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkspaceActivity_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkspaceActivity_contentId_workspaceId_fkey"
    FOREIGN KEY ("contentId", "workspaceId") REFERENCES "Content"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkspaceActivity_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "WorkspaceActivity_workspaceId_createdAt_id_idx"
ON "WorkspaceActivity"("workspaceId", "createdAt", "id");
CREATE INDEX "WorkspaceActivity_contentId_workspaceId_idx"
ON "WorkspaceActivity"("contentId", "workspaceId");
CREATE INDEX "WorkspaceActivity_actorId_idx" ON "WorkspaceActivity"("actorId");

INSERT INTO "WorkspaceActivity" ("id", "workspaceId", "contentId", "actorId", "kind", "createdAt")
SELECT md5('activity/content/' || "id")::uuid::text, "workspaceId", "id", "userId",
       'CONTENT_CREATED', "createdAt"
FROM "Content";

INSERT INTO "WorkspaceActivity" ("id", "workspaceId", "contentId", "actorId", "kind", "createdAt")
SELECT md5('activity/version/' || version."id")::uuid::text, content."workspaceId", content."id",
       version."createdById", 'CONTENT_EDITED', version."createdAt"
FROM "ContentVersion" AS version JOIN "Content" AS content ON content."id" = version."contentId";

INSERT INTO "WorkspaceActivity" ("id", "workspaceId", "contentId", "actorId", "kind", "createdAt")
SELECT md5('activity/comment/' || comment."id")::uuid::text, content."workspaceId", content."id",
       comment."authorId", 'COMMENT_ADDED', comment."createdAt"
FROM "ContentComment" AS comment JOIN "Content" AS content ON content."id" = comment."contentId";
