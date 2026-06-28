-- CreateEnum
CREATE TYPE "InformationType" AS ENUM ('NOTE', 'ARTICLE', 'BOOKMARK', 'LINK', 'PDF', 'AI_SUMMARY');

-- CreateEnum
CREATE TYPE "InformationStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'DELETED');

-- AlterTable
ALTER TABLE "Information" ADD COLUMN     "status" "InformationStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "type" "InformationType" NOT NULL DEFAULT 'NOTE';
