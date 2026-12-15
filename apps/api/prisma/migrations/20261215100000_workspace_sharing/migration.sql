BEGIN;

DROP INDEX "Folder_userId_parentFolderId_name_key";
DROP INDEX "Tag_userId_name_key";
CREATE UNIQUE INDEX "Folder_workspaceId_parentFolderId_name_key"
  ON "Folder"("workspaceId", "parentFolderId", "name");
CREATE UNIQUE INDEX "Tag_workspaceId_name_key"
  ON "Tag"("workspaceId", "name");

COMMIT;
