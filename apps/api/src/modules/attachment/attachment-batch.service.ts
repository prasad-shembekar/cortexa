import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { workspaceScope } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockVersionedContent } from '../content/content-snapshot';
import { AttachmentService } from './attachment.service';

const BATCH_ITEM_SELECT = {
  position: true,
  name: true,
  size: true,
  uploadedAt: true,
  failedAt: true,
  expiresAt: true,
  attachment: {
    select: { id: true, scanState: true, processingStatus: true },
  },
} as const;

@Injectable()
export class AttachmentBatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attachments: AttachmentService,
  ) {}

  create(
    userId: string,
    contentId: string,
    files: { name: string; size: number }[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockVersionedContent(tx, userId, contentId);
      return tx.attachmentBatch.create({
        data: {
          userId,
          contentId,
          items: {
            create: files.map(({ name, size }, position) => ({
              position,
              name,
              size,
            })),
          },
        },
        select: { id: true },
      });
    });
  }

  list(userId: string, contentId: string) {
    return this.prisma.attachmentBatch.findMany({
      where: this.scope(userId, contentId),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 10,
      select: {
        id: true,
        createdAt: true,
        items: { select: BATCH_ITEM_SELECT, orderBy: { position: 'asc' } },
      },
    });
  }

  async upload(
    userId: string,
    contentId: string,
    batchId: string,
    position: number,
    file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('File is required');
    const lease = randomUUID();
    const key = { batchId, position };
    const duplicate = await this.prisma.$transaction(async (tx) => {
      await lockVersionedContent(tx, userId, contentId);
      const item = await tx.attachmentBatchItem.findFirst({
        where: { ...key, batch: this.scope(userId, contentId) },
        select: BATCH_ITEM_SELECT,
      });
      if (!item) throw new NotFoundException('Batch file not found');
      const utf8Name = Buffer.from(file.originalname, 'latin1').toString(
        'utf8',
      );
      const nameMatches =
        item.name === file.originalname ||
        (!utf8Name.includes('\uFFFD') && item.name === utf8Name);
      if (!nameMatches || item.size !== file.size) {
        throw new BadRequestException(
          'File name and size must match the batch.',
        );
      }
      if (item.uploadedAt) {
        if (!item.attachment) {
          throw new ConflictException('The uploaded attachment was removed.');
        }
        return { id: item.attachment.id };
      }
      const now = new Date();
      const active = await tx.attachmentBatchItem.count({
        where: { batchId, expiresAt: { gt: now } },
      });
      if (active)
        throw new ConflictException('A batch file is already uploading.');
      await tx.attachmentBatchItem.update({
        where: { batchId_position: key },
        data: {
          lease,
          expiresAt: new Date(now.getTime() + 180_000),
          failedAt: null,
        },
      });
      return { name: item.name };
    });
    if ('id' in duplicate) return { id: duplicate.id };
    try {
      const attachment = await this.attachments.upload(
        userId,
        { ...file, originalname: duplicate.name },
        { contentId },
        { ...key, lease },
      );
      return { id: attachment.id };
    } catch (error) {
      await this.prisma.attachmentBatchItem.updateMany({
        where: { ...key, lease },
        data: { lease: null, expiresAt: null, failedAt: new Date() },
      });
      throw error;
    }
  }

  private scope(userId: string, contentId: string) {
    return {
      userId,
      contentId,
      content: { ...workspaceScope(userId), deletedAt: null },
    };
  }
}
