/*
  Warnings:

  - You are about to drop the column `order` on the `ContentBlock` table. All the data in the column will be lost.
  - You are about to drop the column `device` on the `RefreshToken` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[contentId,sortOrder]` on the table `ContentBlock` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `extension` to the `Attachment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `sortOrder` to the `ContentBlock` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BlockType" ADD VALUE 'BOOKMARK';
ALTER TYPE "BlockType" ADD VALUE 'EMBED';
ALTER TYPE "BlockType" ADD VALUE 'CALLOUT';

-- DropIndex
DROP INDEX "ContentBlock_contentId_order_idx";

-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "extension" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ContentBlock" DROP COLUMN "order",
ADD COLUMN     "collapsed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sortOrder" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "RefreshToken" DROP COLUMN "device",
ADD COLUMN     "userAgent" TEXT;

-- CreateIndex
CREATE INDEX "ContentBlock_contentId_sortOrder_idx" ON "ContentBlock"("contentId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ContentBlock_contentId_sortOrder_key" ON "ContentBlock"("contentId", "sortOrder");
