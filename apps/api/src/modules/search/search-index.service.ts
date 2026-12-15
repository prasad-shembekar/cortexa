import { Injectable, OnModuleInit } from '@nestjs/common';
import { Attachment, Content, Folder } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { OpenSearchService } from '../../common/opensearch/opensearch.service';
import { PrismaService } from '../../database/prisma/prisma.service';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNotFoundError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }

  const body = error.body;

  return isRecord(body) && body.result === 'not_found';
}

@Injectable()
export class SearchIndexService implements OnModuleInit {
  // Legacy index name retained to preserve existing OpenSearch documents.
  // Rename only through an alias/reindex migration to avoid orphaning indexed data.
  private readonly indexName = 'information-os';

  constructor(
    private readonly openSearchService: OpenSearchService,
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.createIndexIfNotExists();
    } catch (error) {
      this.logger.error(
        'Search index initialization failed; durable outbox delivery will retry',
        { error },
      );
    }
  }

  async createIndexIfNotExists(): Promise<void> {
    const client = this.openSearchService.getClient();

    const exists = await client.indices.exists({
      index: this.indexName,
    });

    if (exists.body) {
      await client.indices.putMapping({
        index: this.indexName,
        body: { properties: { teamWorkspaceId: { type: 'keyword' } } },
      });
      return;
    }

    await client.indices.create({
      index: this.indexName,
      body: {
        settings: {
          number_of_shards: 1,
          number_of_replicas: 0,
        },
        mappings: {
          properties: {
            entityType: { type: 'keyword' },
            entityId: { type: 'keyword' },
            userId: { type: 'keyword' },
            teamWorkspaceId: { type: 'keyword' },
            contentId: { type: 'keyword' },
            title: { type: 'text' },
            description: { type: 'text' },
            name: { type: 'text' },
            originalFileName: { type: 'text' },
            extension: { type: 'keyword' },
            mimeType: { type: 'keyword' },
            contentType: { type: 'keyword' },
            createdAt: { type: 'date' },
            updatedAt: { type: 'date' },
          },
        },
      },
    });
  }

  async indexContent(content: Content): Promise<void> {
    const client = this.openSearchService.getClient();

    await client.index({
      index: this.indexName,
      id: `CONTENT:${content.id}`,
      body: {
        entityType: 'CONTENT',
        entityId: content.id,
        userId: content.userId,
        teamWorkspaceId: await this.getTeamWorkspaceId(content.workspaceId),
        title: content.title,
        description: content.description,
        contentType: content.type,
        createdAt: content.createdAt,
        updatedAt: content.updatedAt,
      },
      refresh: true,
    });
  }

  async deleteContent(contentId: string): Promise<void> {
    const client = this.openSearchService.getClient();

    try {
      await client.delete({
        index: this.indexName,
        id: `CONTENT:${contentId}`,
        refresh: true,
      });
    } catch (error: unknown) {
      if (isNotFoundError(error)) {
        return;
      }

      throw error;
    }
  }

  async indexFolder(folder: Folder): Promise<void> {
    const client = this.openSearchService.getClient();

    await client.index({
      index: this.indexName,
      id: `FOLDER:${folder.id}`,
      body: {
        entityType: 'FOLDER',
        entityId: folder.id,
        userId: folder.userId,
        teamWorkspaceId: await this.getTeamWorkspaceId(folder.workspaceId),
        name: folder.name,
        description: folder.description,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
      },
      refresh: true,
    });
  }

  async deleteFolder(folderId: string): Promise<void> {
    const client = this.openSearchService.getClient();

    try {
      await client.delete({
        index: this.indexName,
        id: `FOLDER:${folderId}`,
        refresh: true,
      });
    } catch (error: unknown) {
      if (isNotFoundError(error)) {
        return;
      }

      throw error;
    }
  }

  async indexAttachment(attachment: Attachment): Promise<void> {
    const client = this.openSearchService.getClient();

    const content = await this.prisma.content.findUnique({
      where: {
        id: attachment.contentId,
      },
      select: {
        userId: true,
        workspace: { select: { id: true, organizationId: true } },
      },
    });

    if (!content) {
      return;
    }

    await client.index({
      index: this.indexName,
      id: `ATTACHMENT:${attachment.id}`,
      body: {
        entityType: 'ATTACHMENT',
        entityId: attachment.id,
        userId: content.userId,
        teamWorkspaceId: content.workspace.organizationId
          ? content.workspace.id
          : undefined,
        contentId: attachment.contentId,
        originalFileName: attachment.originalFileName,
        extension: attachment.extension,
        mimeType: attachment.mimeType,
        createdAt: attachment.createdAt,
        updatedAt: attachment.updatedAt,
      },
      refresh: true,
    });
  }

  async deleteAttachment(attachmentId: string): Promise<void> {
    const client = this.openSearchService.getClient();

    try {
      await client.delete({
        index: this.indexName,
        id: `ATTACHMENT:${attachmentId}`,
        refresh: true,
      });
    } catch (error: unknown) {
      if (isNotFoundError(error)) {
        return;
      }

      throw error;
    }
  }

  async reindexAll(): Promise<void> {
    const client = this.openSearchService.getClient();

    const contents = await this.prisma.content.findMany({
      where: {
        deletedAt: null,
      },
      select: {
        id: true,
        userId: true,
        workspace: { select: { id: true, organizationId: true } },
        title: true,
        description: true,
        type: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const folders = await this.prisma.folder.findMany({
      where: {
        deletedAt: null,
      },
      select: {
        id: true,
        userId: true,
        workspace: { select: { id: true, organizationId: true } },
        name: true,
        description: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const attachments = await this.prisma.attachment.findMany({
      where: {
        content: {
          deletedAt: null,
        },
      },
      select: {
        id: true,
        contentId: true,
        originalFileName: true,
        extension: true,
        mimeType: true,
        createdAt: true,
        updatedAt: true,
        content: {
          select: {
            userId: true,
            workspace: { select: { id: true, organizationId: true } },
          },
        },
      },
    });

    const operations: object[] = [];

    for (const content of contents) {
      operations.push(
        {
          index: {
            _index: this.indexName,
            _id: `CONTENT:${content.id}`,
          },
        },
        {
          entityType: 'CONTENT',
          entityId: content.id,
          userId: content.userId,
          teamWorkspaceId: content.workspace.organizationId
            ? content.workspace.id
            : undefined,
          title: content.title,
          description: content.description,
          contentType: content.type,
          createdAt: content.createdAt,
          updatedAt: content.updatedAt,
        },
      );
    }

    for (const folder of folders) {
      operations.push(
        {
          index: {
            _index: this.indexName,
            _id: `FOLDER:${folder.id}`,
          },
        },
        {
          entityType: 'FOLDER',
          entityId: folder.id,
          userId: folder.userId,
          teamWorkspaceId: folder.workspace.organizationId
            ? folder.workspace.id
            : undefined,
          name: folder.name,
          description: folder.description,
          createdAt: folder.createdAt,
          updatedAt: folder.updatedAt,
        },
      );
    }

    for (const attachment of attachments) {
      operations.push(
        {
          index: {
            _index: this.indexName,
            _id: `ATTACHMENT:${attachment.id}`,
          },
        },
        {
          entityType: 'ATTACHMENT',
          entityId: attachment.id,
          userId: attachment.content.userId,
          teamWorkspaceId: attachment.content.workspace.organizationId
            ? attachment.content.workspace.id
            : undefined,
          contentId: attachment.contentId,
          originalFileName: attachment.originalFileName,
          extension: attachment.extension,
          mimeType: attachment.mimeType,
          createdAt: attachment.createdAt,
          updatedAt: attachment.updatedAt,
        },
      );
    }

    if (operations.length === 0) {
      return;
    }

    await client.bulk({
      body: operations,
      refresh: true,
    });
  }

  private async getTeamWorkspaceId(id: string) {
    const workspace = await this.prisma.workspace.findUniqueOrThrow({
      where: { id },
      select: { organizationId: true },
    });
    return workspace.organizationId ? id : undefined;
  }

  getIndexName(): string {
    return this.indexName;
  }
}
