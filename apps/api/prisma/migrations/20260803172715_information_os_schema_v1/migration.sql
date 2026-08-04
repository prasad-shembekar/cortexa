-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "metadata" JSONB,
ADD COLUMN     "thumbnailPath" TEXT;

-- AlterTable
ALTER TABLE "Content" ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "favorite" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "updatedBy" TEXT;

-- AlterTable
ALTER TABLE "Folder" ADD COLUMN     "description" TEXT,
ADD COLUMN     "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isFavorite" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "RefreshToken" ADD COLUMN     "deviceName" TEXT;

-- CreateIndex
CREATE INDEX "Content_favorite_idx" ON "Content"("favorite");

-- CreateIndex
CREATE INDEX "Folder_isArchived_idx" ON "Folder"("isArchived");

-- CreateIndex
CREATE INDEX "Folder_isFavorite_idx" ON "Folder"("isFavorite");
