import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { workspaceScope } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { SearchRepository } from '../search/search.repository';
import { documentSourceSnapshot } from './document-source-snapshot';
import { KnowledgeAssistantService } from './knowledge-assistant.service';

interface GraphSource {
  chunkId: string;
  contentId: string;
  attachmentId: string;
  title: string;
  quote: string;
}

export interface GraphNode {
  key: string;
  name: string;
  kind: string;
  sources: GraphSource[];
}

export interface GraphEdge {
  key: string;
  subject: string;
  relation: string;
  object: string;
  sources: GraphSource[];
}

@Injectable()
export class KnowledgeGraphService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchRepository,
    private readonly assistant: KnowledgeAssistantService,
  ) {}

  async rebuild(userId: string, contentId: string) {
    const initial = await this.prisma.$transaction(async (tx) => {
      const snapshot = await documentSourceSnapshot(
        tx,
        this.search,
        userId,
        contentId,
      );
      const graph = await tx.documentGraph.findUnique({
        where: { contentId },
        select: { fingerprint: true },
      });
      return {
        ...snapshot,
        saved: graph?.fingerprint === snapshot.fingerprint,
      };
    });
    if (!initial.sources.length) {
      throw new ConflictException(
        'Process a scan-approved document before extracting its graph.',
      );
    }
    if (initial.saved) return { refreshed: false };
    const observations = await this.assistant.extractGraph(
      initial.sources,
      userId,
    );
    const sourceDigests = new Map(
      initial.sources.map((source) => [source.chunkId, source.scanDigest]),
    );
    return this.prisma.$transaction(async (tx) => {
      const current = await documentSourceSnapshot(
        tx,
        this.search,
        userId,
        contentId,
      );
      if (initial.fingerprint !== current.fingerprint) {
        throw new ConflictException(
          'The source document changed while extracting its graph. Try again.',
        );
      }
      const data = {
        fingerprint: current.fingerprint,
        generatedAt: new Date(),
      };
      await tx.documentGraph.upsert({
        where: { contentId },
        create: { contentId, ...data },
        update: data,
      });
      await tx.documentGraphObservation.deleteMany({ where: { contentId } });
      const rows = observations.flatMap(
        ({ chunkId, quote, subject, relation, object }) => {
          const sourceDigest = sourceDigests.get(chunkId);
          return sourceDigest
            ? [
                {
                  contentId,
                  chunkId,
                  sourceDigest,
                  quote,
                  subjectKey: subject.key,
                  subjectName: subject.name,
                  subjectKind: subject.kind,
                  relation,
                  objectKey: object?.key,
                  objectName: object?.name,
                  objectKind: object?.kind,
                },
              ]
            : [];
        },
      );
      if (rows.length)
        await tx.documentGraphObservation.createMany({ data: rows });
      return { refreshed: true };
    });
  }

  async get(userId: string, query: { contentId?: string; entity?: string }) {
    const contentScope = { ...workspaceScope(userId), deletedAt: null };
    if (query.contentId) {
      const visible = await this.prisma.content.count({
        where: { ...contentScope, id: query.contentId },
      });
      if (!visible) throw new NotFoundException('Content not found');
    }
    const observations = await this.prisma.documentGraphObservation.findMany({
      where: {
        contentId: query.contentId,
        graph: { content: contentScope },
        chunk: { attachment: { scanState: 'CLEAN' } },
        ...(query.entity
          ? { OR: [{ subjectKey: query.entity }, { objectKey: query.entity }] }
          : {}),
      },
      include: {
        chunk: {
          select: {
            attachmentId: true,
            attachment: { select: { scanDigest: true } },
            content: { select: { title: true } },
          },
        },
      },
      orderBy: [{ contentId: 'asc' }, { id: 'asc' }],
      take: 201,
    });
    const nodes = new Map<string, GraphNode>();
    const edges = new Map<string, GraphEdge>();
    function addNode(
      key: string,
      name: string,
      kind: string,
      source: GraphSource,
    ) {
      const existing = nodes.get(key);
      if (existing) {
        if (!existing.sources.some(({ chunkId }) => chunkId === source.chunkId))
          existing.sources.push(source);
      } else {
        nodes.set(key, { key, name, kind, sources: [source] });
      }
    }
    for (const observation of observations.slice(0, 200)) {
      if (observation.chunk.attachment.scanDigest !== observation.sourceDigest)
        continue;
      const source = {
        chunkId: observation.chunkId,
        contentId: observation.contentId,
        attachmentId: observation.chunk.attachmentId,
        title: observation.chunk.content.title,
        quote: observation.quote,
      };
      addNode(
        observation.subjectKey,
        observation.subjectName,
        observation.subjectKind,
        source,
      );
      const { objectKey, objectName, objectKind, relation } = observation;
      if (!objectKey || !objectName || !objectKind || !relation) continue;
      addNode(objectKey, objectName, objectKind, source);
      const key = JSON.stringify([observation.subjectKey, relation, objectKey]);
      const existing = edges.get(key);
      if (existing) {
        if (!existing.sources.some(({ chunkId }) => chunkId === source.chunkId))
          existing.sources.push(source);
      } else {
        edges.set(key, {
          key,
          subject: observation.subjectKey,
          relation,
          object: objectKey,
          sources: [source],
        });
      }
    }
    return {
      nodes: [...nodes.values()],
      edges: [...edges.values()],
      truncated: observations.length > 200,
    };
  }
}
