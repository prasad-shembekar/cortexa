import {
  NotFoundException,
  ValidationPipe,
  VersioningType,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  BlockType,
  ContentType,
  DocumentProcessingOutboxStatus,
  SearchOutboxEntityType,
  SearchOutboxOperation,
  SearchOutboxStatus,
  StorageProvider,
  Visibility,
} from '@prisma/client';
import { createECDH, createHash, createHmac, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { gunzipSync } from 'node:zlib';

import { LoggerService } from '../src/common/logger/logger.service';
import { IdService } from '../src/common/id';
import { TokenService } from '../src/common/security';
import { CloudflareR2Service } from '../src/common/storage/cloudflare-r2.service';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { ContentRepository } from '../src/modules/content/content.repository';
import { FolderRepository } from '../src/modules/folder/folder.repository';
import { BlockRepository } from '../src/modules/block/block.repository';
import { AttachmentRepository } from '../src/modules/attachment/attachment.repository';
import { AttachmentService } from '../src/modules/attachment/attachment.service';
import { AttachmentBatchService } from '../src/modules/attachment/attachment-batch.service';
import { DocumentOrganizationService } from '../src/modules/attachment/document-organization.service';
import { ManagedObjectDeletionWorker } from '../src/modules/attachment/managed-object-deletion.worker';
import { SearchOutboxWorker } from '../src/modules/search-outbox/search-outbox.worker';
import { DocumentProcessingOutboxDispatcher } from '../src/modules/document-processing/document-processing-outbox.dispatcher';
import { SearchIndexService } from '../src/modules/search/search-index.service';
import { MetricsService } from '../src/modules/metrics/metrics.service';
import { queueRecoveryPage } from '../src/modules/search/recovery-queue';
import {
  pruneResolvedDeadLetters,
  resolveDeadLetter,
} from '../src/modules/search-outbox/dead-letter-retention';
import { workspaceContext } from '../src/common/workspace/workspace-context';
import { ContentHistoryService } from '../src/modules/content/content-history.service';
import { WorkspaceActivityService } from '../src/modules/content/workspace-activity';
import { BulkContentService } from '../src/modules/content/bulk-content';
import { ContentLinksService } from '../src/modules/content/content-links';
import {
  LibraryArchiveImportService,
  LibraryTransferService,
} from '../src/modules/content/library-transfer';
import { ContentCaptureService } from '../src/modules/content/content-capture';
import { DocumentPreviewWorker } from '../src/modules/document-processing/document-preview.worker';
import { DocumentSummaryService } from '../src/modules/knowledge-assistant/document-summary.service';
import { KnowledgeAssistantService } from '../src/modules/knowledge-assistant/knowledge-assistant.service';
import { KnowledgeGraphService } from '../src/modules/knowledge-assistant/knowledge-graph.service';
import { AssistantMemoryService } from '../src/modules/knowledge-assistant/assistant-memory.service';
import { ResearchWorkflowService } from '../src/modules/knowledge-assistant/research-workflow.service';
import { ResearchWorkflowWorker } from '../src/modules/knowledge-assistant/research-workflow.worker';
import { evaluateRetrieval } from '../src/modules/search/retrieval-evaluation';
import { BillingService } from '../src/modules/billing/billing.service';
import { WorkspaceApiKeyService } from '../src/modules/developer/workspace-api-key.service';
import { WorkspaceApiKeyGuard } from '../src/modules/developer/workspace-api-key.guard';
import { WorkspaceWebhookService } from '../src/modules/developer/workspace-webhook.service';
import { WorkspaceWebhookWorker } from '../src/modules/developer/workspace-webhook.worker';
import { WorkspaceIntegrationService } from '../src/modules/developer/workspace-integration.service';
import { WorkspaceIntegrationWorker } from '../src/modules/developer/workspace-integration.worker';
import { IntegrationSourceError } from '../src/modules/developer/integration-source';
import { DeveloperController } from '../src/modules/developer/developer.controller';
import { ContentService } from '../src/modules/content/content.service';
import { SearchService } from '../src/modules/search/search.service';
import {
  AiUsageService,
  providerUsage,
} from '../src/modules/billing/ai-usage.service';
import { OpenAICompatibleEmbeddingProvider } from '../src/modules/search/openai-compatible-embedding.provider';
import { BillingReconcileWorker } from '../src/modules/billing/billing-reconcile.worker';
import { StripeGateway } from '../src/modules/billing/stripe-gateway';
import { MemoryRetentionWorker } from '../src/modules/knowledge-assistant/memory-retention.worker';
import {
  inspectDeadLetters,
  replayDeadLetter,
} from '../src/modules/document-processing/document-processing-operations';
import { TagRepository } from '../src/modules/tag/tag.repository';
import { SearchRepository } from '../src/modules/search/search.repository';
import { OpenSearchService } from '../src/common/opensearch/opensearch.service';
import { AuthRepository } from '../src/modules/auth/auth.repository';
import { OrganizationService } from '../src/modules/organization/organization.service';
import { OrganizationErasureService } from '../src/modules/organization/organization-erasure.service';
import { InvitationMailWorker } from '../src/modules/organization/invitation-mail.worker';
import { AccountLifecycleService } from '../src/modules/auth/account-lifecycle.service';
import { AccountErasureService } from '../src/modules/auth/account-erasure.service';
import { AccountErasureWorker } from '../src/modules/auth/account-erasure.worker';
import { AuthService } from '../src/modules/auth/auth.service';
import { AccountMailWorker } from '../src/modules/auth/account-mail.worker';
import { accountActionToken } from '../src/modules/auth/account-action-token';
import { PasswordService } from '../src/common/security/password.service';
import { PersonalExportService } from '../src/modules/auth/personal-export.service';
import { PersonalArchiveBuilder } from '../src/modules/auth/personal-archive-builder';
import { PersonalArchiveService } from '../src/modules/auth/personal-archive.service';
import { PersonalArchiveWorker } from '../src/modules/auth/personal-archive.worker';
import { NotificationService } from '../src/modules/notification/notification.service';
import { NotificationEmailWorker } from '../src/modules/notification/notification-email.worker';
import { BrowserPushService } from '../src/modules/notification/browser-push.service';
import { BrowserPushWorker } from '../src/modules/notification/browser-push.worker';

describe('PostgreSQL repository integration (migrations applied)', () => {
  let prisma: PrismaService;
  let contentRepository: ContentRepository;
  let folderRepository: FolderRepository;
  let blockRepository: BlockRepository;
  let attachmentRepository: AttachmentRepository;
  let searchOutboxWorker: SearchOutboxWorker;

  const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  } as unknown as LoggerService;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error(
        'DATABASE_URL is required for PostgreSQL integration tests',
      );
    }

    prisma = new PrismaService(logger);
    await prisma.$connect();
    contentRepository = new ContentRepository(prisma);
    folderRepository = new FolderRepository(prisma);
    blockRepository = new BlockRepository(prisma);
    attachmentRepository = new AttachmentRepository(prisma);
    searchOutboxWorker = new SearchOutboxWorker(
      prisma,
      {} as unknown as SearchIndexService,
      logger,
    );
  });

  beforeEach(async () => {
    await prisma.billingWebhookEvent.deleteMany();
    await prisma.organization.deleteMany();
    await prisma.organizationErasure.deleteMany();
    await prisma.searchOutboxReplayAudit.deleteMany();
    await prisma.outboxDeadLetterResolution.deleteMany();
    await prisma.documentProcessingOutboxReplayAudit.deleteMany();
    await prisma.documentProcessingOutboxEvent.deleteMany();
    await prisma.managedObjectDeletion.deleteMany();
    await prisma.accountErasure.deleteMany();
    await prisma.personalArchive.deleteMany();
    await prisma.searchOutboxEvent.deleteMany();
    await prisma.contentTag.deleteMany();
    await prisma.contentBlock.deleteMany();
    await prisma.attachment.deleteMany();
    await prisma.content.deleteMany();
    await prisma.folder.deleteMany();
    await prisma.tag.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.user.deleteMany();

    await prisma.user.createMany({
      data: [
        {
          id: 'integration-user-a',
          email: 'integration-a@example.test',
          passwordHash: 'test-hash',
          displayName: 'Integration A',
        },
        {
          id: 'integration-user-b',
          email: 'integration-b@example.test',
          passwordHash: 'test-hash',
          displayName: 'Integration B',
        },
      ],
    });

    await prisma.workspace.createMany({
      data: [
        {
          id: 'integration-workspace-a',
          ownerUserId: 'integration-user-a',
          name: 'Personal',
          slug: 'personal',
          isDefault: true,
        },
        {
          id: 'integration-workspace-b',
          ownerUserId: 'integration-user-b',
          name: 'Personal',
          slug: 'personal',
          isDefault: true,
        },
      ],
    });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it('collects operational queue and cost metrics from the migrated database', async () => {
    const metrics = new MetricsService(prisma);
    metrics.onModuleInit();
    const collected = await metrics.getMetrics();
    expect(collected).toContain(
      'cortexa_operational_snapshot_up{service="cortexa-api"} 1',
    );
    expect(collected).toContain(
      'cortexa_queue_ready{queue="documents",service="cortexa-api"} 0',
    );
    expect(collected).toContain(
      'cortexa_ai_cost_24h_micro_usd{estimated="false",service="cortexa-api"} 0',
    );
  });

  it('queues only scoped search rebuilds and clean embedding recovery events', async () => {
    const users = ['integration-user-a', 'integration-user-b'];
    const workspaces = await prisma.workspace.findMany({
      where: { ownerUserId: { in: users } },
      select: { id: true, ownerUserId: true },
    });
    const owner = users[0];
    const workspaceId = workspaces.find(
      ({ ownerUserId }) => ownerUserId === owner,
    )!.id;
    const embedding = {
      provider: 'fixture-provider',
      model: 'fixture-model',
      dimensions: 1536,
    };
    for (const [i, userId] of users.entries()) {
      const contentId = 'recovery-content-' + i;
      const attachmentId = 'recovery-attachment-' + i;
      await prisma.content.create({
        data: {
          id: contentId,
          userId,
          workspaceId: workspaces.find(
            ({ ownerUserId }) => ownerUserId === userId,
          )!.id,
          title: 'Recovery fixture',
          type: ContentType.NOTE,
        },
      });
      await prisma.attachment.create({
        data: {
          id: attachmentId,
          contentId,
          originalFileName: 'source.txt',
          extension: 'txt',
          mimeType: 'text/plain',
          size: 12,
          storageProvider: StorageProvider.CLOUDFLARE_R2,
          path: attachmentId,
          scanState: 'CLEAN',
          scanDigest: 'a'.repeat(64),
        },
      });
      await prisma.documentChunk.create({
        data: {
          id: 'recovery-chunk-' + i,
          contentId,
          attachmentId,
          chunkIndex: 0,
          text: 'Recovery source',
          characterCount: 15,
        },
      });
    }
    const scope = { workspaceId, cursor: '', limit: 1, apply: false };
    await expect(
      prisma.$transaction((tx) =>
        queueRecoveryPage(tx, 'content', scope, embedding),
      ),
    ).resolves.toEqual({
      scanned: 1,
      queued: 0,
      nextCursor: 'recovery-content-0',
    });
    const apply = { ...scope, apply: true };
    await expect(
      prisma.$transaction((tx) =>
        queueRecoveryPage(tx, 'content', apply, embedding),
      ),
    ).resolves.toMatchObject({ scanned: 1, queued: 1 });
    await expect(
      prisma.$transaction((tx) =>
        queueRecoveryPage(tx, 'content', apply, embedding),
      ),
    ).resolves.toMatchObject({ scanned: 1, queued: 0 });
    const event = await prisma.searchOutboxEvent.findFirstOrThrow({
      where: { entityId: 'recovery-content-0' },
    });
    const resolution = {
      queue: 'search' as const,
      eventId: event.id,
      actor: 'fixture-operator',
      reason: 'Index rebuilt',
    };
    await expect(
      prisma.$transaction((tx) => resolveDeadLetter(tx, resolution, true)),
    ).rejects.toThrow('DEAD_LETTER');
    await prisma.searchOutboxEvent.update({
      where: { id: event.id },
      data: { status: 'DEAD_LETTER', attempts: 7 },
    });
    await expect(
      prisma.$transaction((tx) => resolveDeadLetter(tx, resolution, false)),
    ).resolves.toMatchObject({ attempts: 7, apply: false });
    await expect(pruneResolvedDeadLetters(prisma)).resolves.toBe(0);
    await expect(
      prisma.$transaction((tx) => resolveDeadLetter(tx, resolution, true)),
    ).resolves.toMatchObject({ attempts: 7, apply: true });
    const key = { queue: resolution.queue, eventId: resolution.eventId };
    expect(
      await prisma.searchOutboxEvent.findUnique({ where: { id: event.id } }),
    ).toBeNull();
    expect(
      await prisma.outboxDeadLetterResolution.findUnique({
        where: { queue_eventId: key },
      }),
    ).toMatchObject({ attempts: 7, actor: resolution.actor });
    await prisma.outboxDeadLetterResolution.update({
      where: { queue_eventId: key },
      data: { resolvedAt: new Date(0) },
    });
    await expect(pruneResolvedDeadLetters(prisma)).resolves.toBe(1);
    await expect(
      prisma.$transaction((tx) =>
        queueRecoveryPage(tx, 'embedding', apply, embedding),
      ),
    ).resolves.toMatchObject({
      scanned: 1,
      queued: 1,
      nextCursor: 'recovery-chunk-0',
    });
    await expect(
      prisma.$transaction((tx) =>
        queueRecoveryPage(tx, 'embedding', apply, embedding),
      ),
    ).resolves.toMatchObject({ scanned: 1, queued: 0 });
    expect(await prisma.embeddingOutboxEvent.findMany()).toMatchObject([
      {
        chunkId: 'recovery-chunk-0',
        provider: embedding.provider,
        model: embedding.model,
      },
    ]);
    await prisma.attachment.update({
      where: { id: 'recovery-attachment-0' },
      data: { scanState: 'QUARANTINED', scanDigest: null },
    });
    await expect(
      prisma.$transaction((tx) =>
        queueRecoveryPage(tx, 'embedding', apply, embedding),
      ),
    ).resolves.toMatchObject({ scanned: 0, queued: 0 });
  });

  it('scopes session management by owner and blocks rotation after revocation', async () => {
    const auth = new AuthRepository(prisma);
    const userId = 'integration-user-a';
    const otherUser = 'integration-user-b';
    const current = {
      id: 'session-test-token',
      userId,
      sessionId: 'session-test-family',
      jti: 'session-test-jti',
      tokenHash: 'test-token-hash',
      expiresAt: new Date(Date.now() + 60_000),
    };
    await auth.createRefreshToken(current, 'Integration browser');
    await expect(auth.isActiveSession(userId, current.sessionId)).resolves.toBe(
      true,
    );
    await expect(
      auth.isActiveSession(otherUser, current.sessionId),
    ).resolves.toBe(false);
    await expect(
      auth.revokeSessions(otherUser, current.sessionId),
    ).resolves.toEqual({ count: 0 });
    await expect(auth.listSessions(otherUser)).resolves.toEqual([]);

    const next = {
      ...current,
      id: 'session-test-next',
      jti: 'session-test-next-jti',
    };
    await expect(auth.rotateRefreshToken(current.id, next)).resolves.toBe(true);
    await expect(
      auth.revokeSessions(userId, current.sessionId),
    ).resolves.toEqual({ count: 1 });
    await expect(auth.isActiveSession(userId, current.sessionId)).resolves.toBe(
      false,
    );
    await expect(
      auth.rotateRefreshToken(next.id, {
        ...next,
        id: 'session-test-later',
        jti: 'session-test-later-jti',
      }),
    ).resolves.toBe(false);
    await expect(auth.listSessions(userId)).resolves.toEqual([]);
  });

  it('delivers account action mail, enforces single use and revokes access after password recovery', async () => {
    const key = 'd'.repeat(64);
    const config = new ConfigService({
      REQUIRE_EMAIL_VERIFICATION: true,
      INVITATION_MAIL_API_KEY: 'test-provider-key',
      INVITATION_MAIL_TOKEN_KEY: key,
      INVITATION_MAIL_FROM: 'mail@example.test',
      INVITATION_MAIL_ORIGIN: 'https://app.example.test',
    });
    const passwords = new PasswordService();
    const accounts = new AccountLifecycleService(prisma, config, passwords);
    const auth = new AuthRepository(prisma);
    const email = 'new-account@example.test';
    const user = await auth.createUser(
      {
        id: 'account-lifecycle-user',
        email,
        displayName: 'Account Lifecycle',
        passwordHash: 'old-password-hash',
      },
      accounts.prepareRegistration(email),
    );
    expect(user.requiresEmailVerification).toBe(true);
    expect(user.emailVerifiedAt).toBeNull();

    const verifyKey = {
      userId_purpose: { userId: user.id, purpose: 'VERIFY_EMAIL' as const },
    };
    const action = await prisma.accountAction.findUniqueOrThrow({
      where: verifyKey,
    });
    await accounts.requestAction(email, 'VERIFY_EMAIL');
    expect(
      (await prisma.accountAction.findUniqueOrThrow({ where: verifyKey })).id,
    ).toBe(action.id);
    const token = accountActionToken(action.id, 'VERIFY_EMAIL', key);
    expect(action.tokenHash).not.toBe(token);
    await expect(accounts.verifyEmail('0'.repeat(64))).rejects.toThrow(
      'invalid, expired or already used',
    );
    await expect(
      accounts.resetPassword(token, 'replacement secret'),
    ).rejects.toThrow('invalid, expired or already used');

    const send = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await new AccountMailWorker(prisma, config, logger)['poll']();
      const payload = send.mock.calls[0]?.[1]?.body;
      if (typeof payload !== 'string')
        throw new Error('Expected account email JSON');
      expect(payload).toContain(
        `https://app.example.test/verify-email#token=${token}`,
      );
      expect(
        (await prisma.accountAction.findUniqueOrThrow({ where: verifyKey }))
          .sentAt,
      ).not.toBeNull();
    } finally {
      send.mockRestore();
    }

    const raced = await Promise.allSettled([
      accounts.verifyEmail(token),
      accounts.verifyEmail(token),
    ]);
    expect(raced.filter(({ status }) => status === 'fulfilled')).toHaveLength(
      1,
    );
    expect((await auth.findUserById(user.id)).emailVerifiedAt).not.toBeNull();
    await expect(
      accounts.requestAction('missing@example.test', 'RESET_PASSWORD'),
    ).resolves.toEqual({ accepted: true });
    await auth.createRefreshToken({
      id: 'recovery-session-token',
      sessionId: 'recovery-session',
      jti: 'recovery-jti',
      userId: user.id,
      tokenHash: 'test-hash',
      expiresAt: new Date(Date.now() + 60_000),
    });
    await accounts.requestAction(email, 'RESET_PASSWORD');
    const resetKey = {
      userId_purpose: { userId: user.id, purpose: 'RESET_PASSWORD' as const },
    };
    const reset = await prisma.accountAction.findUniqueOrThrow({
      where: resetKey,
    });
    const resetToken = accountActionToken(reset.id, 'RESET_PASSWORD', key);
    await prisma.accountAction.update({
      where: resetKey,
      data: { expiresAt: new Date(0) },
    });
    await expect(
      accounts.resetPassword(resetToken, 'replacement secret'),
    ).rejects.toThrow('invalid, expired or already used');
    expect(await auth.isActiveSession(user.id, 'recovery-session')).toBe(true);
    await prisma.accountAction.update({
      where: resetKey,
      data: { expiresAt: new Date(Date.now() + 60_000) },
    });
    await expect(
      accounts.resetPassword(resetToken, 'replacement secret'),
    ).resolves.toEqual({ reset: true });
    await expect(
      accounts.resetPassword(resetToken, 'another replacement'),
    ).rejects.toThrow('invalid, expired or already used');
    const updated = await auth.findUserById(user.id);
    expect(
      await passwords.compare('replacement secret', updated.passwordHash),
    ).toBe(true);
    expect(await auth.isActiveSession(user.id, 'recovery-session')).toBe(false);
    await expect(
      auth.createRefreshToken(
        {
          id: 'racing-login-token',
          sessionId: 'racing-login',
          jti: 'racing-login-jti',
          userId: user.id,
          tokenHash: 'test-hash',
          expiresAt: new Date(Date.now() + 60_000),
        },
        'browser',
        'old-password-hash',
      ),
    ).resolves.toBeNull();
  });

  it('transfers ownership only from an owner to a verified member of the same organization', async () => {
    const ownerId = 'integration-user-a';
    const recipientId = 'integration-user-b';
    const organizations = new OrganizationService(
      prisma,
      new ConfigService({ REQUIRE_EMAIL_VERIFICATION: true }),
    );
    const organization = await organizations.create(ownerId, {
      name: 'Transfer Test',
    });
    const recipient = await prisma.organizationMember.create({
      data: {
        organizationId: organization.id,
        userId: recipientId,
        id: 'transfer-recipient',
        role: 'MEMBER',
      },
    });
    await expect(
      organizations.transferOwnership(
        recipientId,
        organization.id,
        recipient.id,
      ),
    ).rejects.toThrow('Only an owner');
    await expect(
      organizations.transferOwnership(
        ownerId,
        organization.id,
        'another-organization-seat',
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(
      organizations.transferOwnership(ownerId, organization.id, recipient.id),
    ).rejects.toThrow('verify their email');
    await prisma.user.update({
      where: { id: recipientId },
      data: { emailVerifiedAt: new Date() },
    });
    await expect(
      organizations.transferOwnership(ownerId, organization.id, recipient.id),
    ).resolves.toMatchObject({ ownerMemberId: recipient.id });
    const roles = await prisma.organizationMember.findMany({
      where: { organizationId: organization.id },
    });
    expect(roles.find(({ userId }) => userId === recipientId)?.role).toBe(
      'OWNER',
    );
    expect(roles.find(({ userId }) => userId === ownerId)?.role).toBe('ADMIN');
    await expect(
      organizations.transferOwnership(ownerId, organization.id, recipient.id),
    ).rejects.toThrow('Only an owner');
    const audit = await organizations.listAudit(recipientId, organization.id);
    expect(audit.events.map((event) => event.action)).toContain(
      'ORGANIZATION_OWNERSHIP_TRANSFERRED',
    );
  });

  it('shares team content and history with members while isolating personal data, sibling workspaces, and revoked users', async () => {
    const owner = 'integration-user-a';
    const member = 'integration-user-b';
    const organizationId = 'integration-org';
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: 'Integration Team',
        slug: 'integration-team',
        members: {
          create: [
            { id: 'seat-owner', userId: owner, role: 'OWNER' },
            { id: 'seat-member', userId: member, role: 'MEMBER' },
          ],
        },
        workspaces: {
          create: [
            { id: 'team-home', name: 'Home', slug: 'home' },
            { id: 'team-other', name: 'Other', slug: 'other' },
          ],
        },
      },
    });
    const inTeam = <T>(userId: string, run: () => T, id = 'team-home') =>
      workspaceContext.run({ userId, organizationId, id }, run);
    const dto = {
      title: 'Scoped note',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    };
    const personal = await contentRepository.create(
      'workspace-personal-note',
      owner,
      dto,
    );
    const shared = await inTeam(owner, () =>
      contentRepository.create('workspace-team-note', owner, dto),
    );
    const exported = await inTeam(owner, () =>
      new PersonalExportService(prisma).export(owner),
    );
    const bundle: unknown = JSON.parse(exported.toString('utf8'));
    expect(bundle).toMatchObject({
      account: { id: owner },
      contents: [{ id: personal.id }],
    });
    expect(exported.toString('utf8')).not.toContain(shared.id);
    expect(exported.toString('utf8')).not.toContain('passwordHash');
    const tags = new TagRepository(prisma);
    const tag = await inTeam(owner, () =>
      tags.create(owner, 'team-tag', { name: 'Shared tag' }),
    );
    await inTeam(member, () => tags.assignToContent(member, shared.id, tag.id));
    const history = new ContentHistoryService(prisma, contentRepository);
    const comment = await inTeam(member, () =>
      history.createComment(member, shared.id, {
        body: 'Reviewed with the team.',
      }),
    );
    await expect(
      inTeam(owner, () => history.listComments(owner, shared.id)),
    ).resolves.toMatchObject([{ id: comment.id, authorId: member }]);
    const organizations = new OrganizationService(prisma);
    await expect(
      inTeam(member, () => new LibraryTransferService(prisma).export(member)),
    ).rejects.toThrow('Only owners and administrators');
    await expect(
      organizations.listAudit(owner, organizationId),
    ).resolves.toMatchObject({
      events: [
        {
          action: 'CONTENT_COMMENT_CREATED',
          actor: { displayName: 'Integration B' },
        },
      ],
      nextCursor: null,
    });
    await expect(
      organizations.listAudit(member, organizationId),
    ).rejects.toThrow('Only organization administrators');
    const mailConfig = new ConfigService({
      INVITATION_MAIL_API_KEY: 'mock-provider-key',
      INVITATION_MAIL_TOKEN_KEY: 'e'.repeat(64),
      INVITATION_MAIL_FROM: 'mail@example.test',
      INVITATION_MAIL_ORIGIN: 'https://app.example.test',
    });
    const invitation = await new OrganizationService(prisma, mailConfig).invite(
      owner,
      organizationId,
      { email: 'invitee@example.test', role: 'MEMBER' },
    );
    expect(invitation.mailStatus).toBe('QUEUED');
    const send = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      const worker = new InvitationMailWorker(prisma, mailConfig, logger);
      await worker['poll']();
      await expect(
        prisma.organizationInvitation.findUnique({
          where: { id: invitation.id },
        }),
      ).resolves.toMatchObject({ mailStatus: 'SENT', mailAttempts: 1 });
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      send.mockRestore();
    }
    await expect(
      inTeam(owner, () => history.deleteComment(owner, shared.id, comment.id)),
    ).rejects.toThrow(NotFoundException);
    await inTeam(owner, () =>
      history.createComment(owner, shared.id, {
        body: 'Thanks for the review.',
        parentCommentId: comment.id,
      }),
    );
    expect(
      await prisma.notification.count({
        where: { userId: member, type: 'WORKSPACE_COMMENT_REPLY' },
      }),
    ).toBe(1);
    await expect(
      inTeam(owner, () =>
        history.mentionCandidates(owner, shared.id, 'Integration B'),
      ),
    ).resolves.toEqual([{ id: member, displayName: 'Integration B' }]);
    await expect(
      inTeam(owner, () =>
        history.createComment(owner, shared.id, {
          body: '@Unrelated user do not notify',
          mentionUserIds: ['nonmember'],
        }),
      ),
    ).rejects.toThrow('active team members');
    await prisma.user.update({
      where: { id: member },
      data: { emailVerifiedAt: new Date(), notificationEmailEnabled: true },
    });
    const vapid = createECDH('prime256v1');
    vapid.setPrivateKey(Buffer.alloc(32, 1));
    const browser = createECDH('prime256v1');
    browser.generateKeys();
    const pushConfig = new ConfigService({
      WEB_PUSH_SUBJECT: 'mailto:push@example.test',
      WEB_PUSH_PUBLIC_KEY: vapid.getPublicKey().toString('base64url'),
      WEB_PUSH_PRIVATE_KEY: vapid.getPrivateKey().toString('base64url'),
    });
    const pushSession = await prisma.authSession.create({
      data: {
        id: 'workspace-push-session',
        userId: member,
        expiresAt: new Date(Date.now() + 120_000),
      },
    });
    const push = new BrowserPushService(prisma, pushConfig);
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/cortexa-test',
      publicKey: browser.getPublicKey().toString('base64url'),
      auth: Buffer.alloc(16, 2).toString('base64url'),
    };
    await expect(
      push.subscribe(member, pushSession.id, {
        ...subscription,
        endpoint: 'https://fcm.googleapis.com.untrusted.example/send',
      }),
    ).rejects.toThrow('unsupported');
    await expect(
      push.subscribe(owner, pushSession.id, subscription),
    ).rejects.toThrow();
    await expect(
      push.subscribe(member, pushSession.id, subscription),
    ).resolves.toEqual({ enabled: true });
    await inTeam(owner, () =>
      history.createComment(owner, shared.id, {
        body: 'Thanks, @Integration B',
        parentCommentId: comment.id,
        mentionUserIds: [member],
      }),
    );
    const notifications = new NotificationService(prisma);
    const activity = new WorkspaceActivityService(prisma);
    const sibling = await inTeam(
      owner,
      () => contentRepository.create('activity-sibling', owner, dto),
      'team-other',
    );
    const sharedActivity = await inTeam(member, () => activity.list(member));
    expect(sharedActivity.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'COMMENT_ADDED',
          actor: { displayName: 'Integration A' },
          content: { id: shared.id, title: shared.title },
        }),
      ]),
    );
    expect(JSON.stringify(sharedActivity)).not.toContain(
      'Thanks, @Integration B',
    );
    expect(
      sharedActivity.events.some(({ content }) => content?.id === sibling.id),
    ).toBe(false);
    const organizationActivity = await inTeam(member, () =>
      activity.list(member, undefined, 'organization'),
    );
    expect(
      organizationActivity.events.map(({ content }) => content?.id),
    ).toEqual(expect.arrayContaining([shared.id, sibling.id]));
    expect(
      organizationActivity.events.some(
        ({ content }) => content?.id === personal.id,
      ),
    ).toBe(false);
    expect(
      (await activity.list(owner)).events.every(
        ({ content }) => content?.id !== shared.id,
      ),
    ).toBe(true);
    const foreignCursor = sharedActivity.events[0].id;
    await expect(activity.list(owner, foreignCursor)).rejects.toThrow(
      'Invalid activity cursor',
    );
    const inbox = await notifications.list(member, {
      page: 1,
      limit: 20,
      unreadOnly: true,
    });
    expect(inbox.meta.total).toBe(2);
    const worker = new NotificationEmailWorker(prisma, mailConfig, logger);
    const deliverMail = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await worker['poll']();
      const delivery = deliverMail.mock.calls[0]?.[1];
      expect(new Headers(delivery?.headers).get('idempotency-key')).toMatch(
        /^cortexa-notification\//,
      );
      if (typeof delivery?.body !== 'string')
        throw new Error('Expected notification email JSON');
      expect(delivery.body).toContain('https://app.example.test/notifications');
      expect(delivery.body).not.toContain('Thanks, @Integration B');
      expect(
        await prisma.notification.count({
          where: { userId: member, emailSentAt: { not: null } },
        }),
      ).toBe(1);

      await inTeam(owner, () =>
        history.createComment(owner, shared.id, {
          body: 'Please review, @Integration B',
          mentionUserIds: [member],
        }),
      );
      await new AuthRepository(prisma).updateProfile(member, {
        notificationEmailEnabled: false,
      });
      await worker['poll']();
      expect(deliverMail).toHaveBeenCalledTimes(1);
      expect(
        await prisma.notification.count({
          where: { userId: member, emailLastError: 'OPTED_OUT' },
        }),
      ).toBe(1);
    } finally {
      deliverMail.mockRestore();
    }
    expect(await prisma.browserPushDelivery.count()).toBe(2);
    const pushWorker = new BrowserPushWorker(prisma, pushConfig, logger);
    const deliverPush = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 201 }));
    try {
      await expect(pushWorker.processNext()).resolves.toBe(true);
      expect(deliverPush).toHaveBeenCalledTimes(1);
      const request = deliverPush.mock.calls[0]?.[1];
      const headers = new Headers(request?.headers);
      expect(headers.get('Content-Encoding')).toBe('aes128gcm');
      expect(headers.get('Authorization')).toMatch(/^vapid /);
      expect(request?.redirect).toBe('manual');
      expect(await prisma.browserPushDelivery.count()).toBe(1);
    } finally {
      deliverPush.mockRestore();
    }
    expect(
      inbox.data.filter((item) => item.type === 'WORKSPACE_COMMENT_MENTION'),
    ).toMatchObject([
      { contentId: shared.id, workspaceId: shared.workspaceId },
    ]);
    await expect(
      inTeam(member, () => contentRepository.findById(member, personal.id)),
    ).rejects.toThrow(NotFoundException);
    await expect(
      inTeam(
        member,
        () => contentRepository.findById(member, shared.id),
        'team-other',
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(contentRepository.findById(owner, shared.id)).rejects.toThrow(
      NotFoundException,
    );
    const attachment = await inTeam(owner, () =>
      attachmentRepository.create(owner, 'team-attachment', {
        contentId: shared.id,
        storageProvider: StorageProvider.LOCAL,
        originalFileName: 'notes.txt',
        path: 'notes.txt',
        extension: 'txt',
        size: 10,
        mimeType: 'text/plain',
      }),
    );
    const chunk = await prisma.documentChunk.create({
      data: {
        id: 'team-chunk',
        attachmentId: attachment.id,
        contentId: shared.id,
        chunkIndex: 0,
        text: 'Team maintains Notes.',
        characterCount: 21,
        startOffset: 0,
        endOffset: 21,
      },
    });
    const vector = Array.from({ length: 1536 }, (_, index) =>
      Number(index === 0),
    );
    const literal = '[' + vector.join(',') + ']';
    await prisma.$executeRaw`
      INSERT INTO "ChunkEmbedding" ("id", "chunkId", "userId", "provider", "model", "embedding", "updatedAt")
      VALUES ('team-vector', ${chunk.id}, ${owner}, 'test', 'test', ${literal}::vector, NOW())
    `;
    const search = new SearchRepository({} as OpenSearchService, prisma, {
      dimensions: 1536,
      providerName: 'test',
      model: 'test',
      isConfigured: () => true,
      embed: () => Promise.resolve([vector]),
    });
    await expect(
      inTeam(member, () => search.retrieveRelevantChunks(member, 'notes')),
    ).resolves.toEqual([]);
    await expect(
      inTeam(member, () => search.loadSummarySources(member, shared.id, 10)),
    ).resolves.toEqual([]);
    await prisma.attachment.update({
      where: { id: attachment.id },
      data: { scanState: 'CLEAN', scanDigest: 'a'.repeat(64) },
    });
    await expect(
      inTeam(member, () => search.retrieveRelevantChunks(member, 'notes')),
    ).resolves.toMatchObject([{ chunkId: chunk.id }]);
    await expect(
      search.retrieveRelevantChunks(owner, 'notes'),
    ).resolves.toEqual([]);
    await expect(
      inTeam(
        member,
        () => search.retrieveRelevantChunks(member, 'notes'),
        'team-other',
      ),
    ).resolves.toEqual([]);
    await expect(
      attachmentRepository.findByIdForUser(owner, attachment.id),
    ).rejects.toThrow(NotFoundException);
    const config = new ConfigService({ AI_CHAT_API_KEY: 'integration-key' });
    const assistant = new KnowledgeAssistantService(search, config);
    const summaries = new DocumentSummaryService(prisma, search, assistant);
    const knowledgeGraph = new KnowledgeGraphService(prisma, search, assistant);
    const memory = new AssistantMemoryService(prisma);
    await inTeam(member, () =>
      memory.preferences(member, { enabled: true, retentionDays: 30 }),
    );
    await expect(
      inTeam(member, () =>
        memory.create(member, 'Atlas project terminology', personal.id),
      ),
    ).rejects.toThrow(NotFoundException);
    const memoryEntry = await inTeam(member, () =>
      memory.create(member, 'Atlas project terminology', shared.id),
    );
    await expect(
      inTeam(owner, () => memory.relevant(owner, 'Atlas terminology')),
    ).resolves.toEqual([]);
    await expect(memory.relevant(member, 'Atlas terminology')).resolves.toEqual(
      [],
    );
    await expect(
      inTeam(member, () => memory.relevant(member, 'Atlas terminology')),
    ).resolves.toEqual([memoryEntry.text]);
    const completion = () =>
      Response.json({
        choices: [{ message: { content: 'Notes from this workspace. [S1]' } }],
      });
    const provider = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(completion());
    try {
      await expect(summaries.get(owner, shared.id)).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        inTeam(member, () => summaries.generate(member, shared.id, 'BRIEF')),
      ).resolves.toMatchObject({ status: 'READY', style: 'BRIEF' });
      await expect(
        inTeam(owner, () => summaries.get(owner, shared.id)),
      ).resolves.toMatchObject({
        status: 'READY',
        answer: 'Notes from this workspace. [S1]',
        citations: [{ attachmentId: attachment.id, chunkId: chunk.id }],
      });
      provider.mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  observations: [
                    {
                      source: 'S1',
                      quote: chunk.text,
                      subject: { name: 'Team', kind: 'ORGANIZATION' },
                      relation: 'maintains',
                      object: { name: 'Notes', kind: 'PROJECT' },
                    },
                  ],
                }),
              },
            },
          ],
        }),
      );
      await expect(knowledgeGraph.rebuild(owner, shared.id)).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        inTeam(member, () => knowledgeGraph.rebuild(member, shared.id)),
      ).resolves.toEqual({ refreshed: true });
      await expect(
        inTeam(member, () => knowledgeGraph.rebuild(member, shared.id)),
      ).resolves.toEqual({ refreshed: false });
      await expect(
        inTeam(member, () =>
          knowledgeGraph.get(member, { entity: 'PROJECT:notes' }),
        ),
      ).resolves.toMatchObject({
        edges: [
          {
            subject: 'ORGANIZATION:team',
            relation: 'maintains',
            object: 'PROJECT:notes',
            sources: [{ attachmentId: attachment.id }],
          },
        ],
      });
      await expect(
        inTeam(member, () => knowledgeGraph.get(member, {}), 'team-other'),
      ).resolves.toMatchObject({ nodes: [], edges: [] });
      provider.mockImplementationOnce(async () => {
        await prisma.attachment.update({
          where: { id: attachment.id },
          data: { scanState: 'QUARANTINED', scanDigest: null },
        });
        return completion();
      });
      await expect(
        inTeam(member, () => summaries.generate(member, shared.id, 'ACTIONS')),
      ).rejects.toThrow('document changed');
      await expect(
        inTeam(member, () => summaries.get(member, shared.id)),
      ).resolves.toEqual({
        status: 'STALE',
        style: 'BRIEF',
        hasSources: false,
      });
      await expect(
        inTeam(member, () => knowledgeGraph.get(member, {})),
      ).resolves.toMatchObject({ nodes: [], edges: [] });
      await prisma.documentChunk.delete({ where: { id: chunk.id } });
      expect(await prisma.documentGraphObservation.count()).toBe(0);
    } finally {
      provider.mockRestore();
    }
    await prisma.organizationMember.delete({ where: { id: 'seat-member' } });
    await expect(inTeam(member, () => memory.list(member))).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      inTeam(member, () => summaries.get(member, shared.id)),
    ).rejects.toThrow(NotFoundException);
    await expect(inTeam(member, () => activity.list(member))).resolves.toEqual({
      events: [],
      nextCursor: null,
    });
    await expect(
      inTeam(member, () => activity.list(member, undefined, 'organization')),
    ).resolves.toEqual({
      events: [],
      nextCursor: null,
    });
    const revokedPush = jest.spyOn(global, 'fetch');
    try {
      await expect(pushWorker.processNext()).resolves.toBe(true);
      expect(revokedPush).not.toHaveBeenCalled();
      expect(await prisma.browserPushDelivery.count()).toBe(0);
      await expect(push.unsubscribe(member, pushSession.id)).resolves.toEqual({
        enabled: false,
      });
    } finally {
      revokedPush.mockRestore();
    }
    await expect(
      notifications.list(member, { page: 1, limit: 20, unreadOnly: true }),
    ).resolves.toMatchObject({ data: [], meta: { unreadCount: 0 } });
    await expect(
      organizations.listAudit(member, organizationId),
    ).rejects.toThrow(NotFoundException);
    await expect(
      inTeam(member, () => search.retrieveRelevantChunks(member, 'notes')),
    ).resolves.toEqual([]);
    await expect(
      inTeam(member, () => contentRepository.findById(member, shared.id)),
    ).rejects.toThrow(NotFoundException);
  });

  it('pages workspace activity without exposing a trashed title or duplicating equal-timestamp events', async () => {
    const owner = 'integration-user-a';
    const content = await contentRepository.create('activity-source', owner, {
      title: 'Title removed from the feed',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    });
    await blockRepository.create(owner, 'activity-block', {
      contentId: content.id,
      type: BlockType.PARAGRAPH,
      sortOrder: 0,
      data: { text: 'Author edit' },
    });
    const activity = new WorkspaceActivityService(prisma);
    expect(
      (await activity.list(owner)).events.map(({ kind }) => kind),
    ).toContain('CONTENT_EDITED');
    await contentRepository.remove(owner, content.id);
    await expect(
      blockRepository.findByIdForUser(owner, 'activity-block'),
    ).rejects.toThrow(NotFoundException);
    await prisma.workspaceActivity.createMany({
      data: Array.from({ length: 24 }, () => ({
        id: randomUUID(),
        actorId: owner,
        workspaceId: content.workspaceId,
        contentId: content.id,
        kind: 'CONTENT_EDITED',
        createdAt: new Date('2020-01-01'),
      })),
    });
    const recent = await activity.list(owner);
    expect(recent.events).toHaveLength(25);
    expect(recent.events.every(({ content }) => content === null)).toBe(true);
    expect(recent.nextCursor).toBeTruthy();
    const older = await activity.list(owner, recent.nextCursor!);
    expect(older.events).toHaveLength(2);
    expect(
      new Set([...recent.events, ...older.events].map(({ id }) => id)).size,
    ).toBe(27);
    expect(older.nextCursor).toBeNull();
  });

  it('compares and restores rich document versions while preserving legacy metadata-only restores', async () => {
    const owner = 'integration-user-a';
    const content = await contentRepository.create('version-source', owner, {
      title: 'Version source',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    });
    await blockRepository.create(owner, 'version-parent', {
      contentId: content.id,
      type: BlockType.PARAGRAPH,
      sortOrder: 0,
      data: { text: 'Parent' },
    });
    await blockRepository.create(owner, 'version-child', {
      contentId: content.id,
      parentBlockId: 'version-parent',
      type: BlockType.PARAGRAPH,
      sortOrder: 1,
      data: { text: 'First draft' },
    });
    const originalPath = `attachments/${owner}/${content.id}/version-attachment.txt`;
    await attachmentRepository.createUploaded(owner, 'version-attachment', {
      contentId: content.id,
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      originalFileName: 'Draft outline.txt',
      extension: 'txt',
      path: originalPath,
      mimeType: 'text/plain',
      size: 20,
    });
    const digest = 'a'.repeat(64);
    await prisma.attachment.update({
      where: { id: 'version-attachment' },
      data: { scanState: 'CLEAN', scanDigest: digest },
    });
    await blockRepository.update(owner, 'version-child', {
      data: { text: 'Revised draft' },
    });
    const history = new ContentHistoryService(prisma, contentRepository);
    const [saved] = await history.listVersions(
      owner,
      content.id,
      undefined,
      true,
    );
    expect(saved.snapshot).toMatchObject({
      title: 'Version source',
      format: 2,
    });
    expect(saved.snapshot).not.toHaveProperty('blocks');
    await expect(
      history.compareVersion('integration-user-b', content.id, saved.id),
    ).rejects.toThrow(NotFoundException);
    const comparison = await history.compareVersion(
      owner,
      content.id,
      saved.id,
    );
    expect(comparison.blocks).toMatchObject({
      total: 1,
      changes: [
        {
          id: 'version-child',
        },
      ],
    });
    expect(comparison.blocks?.changes[0].before).toContain('First draft');
    expect(comparison.blocks?.changes[0].current).toContain('Revised draft');
    expect(comparison.attachments?.total).toBe(0);
    await attachmentRepository.delete(owner, 'version-attachment');
    expect(
      await prisma.managedObjectDeletion.count({
        where: { key: originalPath },
      }),
    ).toBe(0);
    expect(
      (await history.compareVersion(owner, content.id, saved.id)).attachments
        ?.total,
    ).toBe(1);
    await history.restoreVersion(owner, content.id, saved.id);
    expect(
      await prisma.attachment.findUnique({
        where: { id: 'version-attachment' },
      }),
    ).toMatchObject({
      path: originalPath,
      scanState: 'PENDING',
      scanDigest: null,
      restoredDigest: digest,
    });
    expect(
      await prisma.documentProcessingOutboxEvent.count({
        where: { attachmentId: 'version-attachment' },
      }),
    ).toBe(1);
    const restored = await blockRepository.findByIdForUser(
      owner,
      'version-child',
    );
    expect(restored).toMatchObject({
      parentBlockId: 'version-parent',
      data: { text: 'First draft' },
    });
    const legacy = await prisma.contentVersion.create({
      data: {
        id: 'version-legacy-fixture',
        contentId: content.id,
        versionNumber: 999,
        createdById: owner,
        snapshot: {
          title: 'Legacy title',
          type: ContentType.NOTE,
          visibility: Visibility.PRIVATE,
        },
      },
    });
    await expect(
      history.restoreVersion(owner, content.id, legacy.id),
    ).resolves.toMatchObject({ title: 'Legacy title' });
    await expect(
      blockRepository.findByIdForUser(owner, 'version-child'),
    ).resolves.toMatchObject({ data: { text: 'First draft' } });
  });

  it('applies bulk content changes atomically and preserves authorized scope on retries', async () => {
    const owner = 'integration-user-a';
    const other = 'integration-user-b';
    const dto = {
      title: 'Bulk fixture',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    };
    const first = await contentRepository.create('bulk-first', owner, dto);
    const second = await contentRepository.create('bulk-second', owner, dto);
    const foreign = await contentRepository.create('bulk-foreign', other, dto);
    const ids = [first.id, second.id];
    const service = new BulkContentService(prisma);
    await expect(
      service.apply(owner, { ids: [first.id, foreign.id], action: 'TRASH' }),
    ).rejects.toThrow(NotFoundException);
    expect(
      await prisma.content.count({
        where: { id: { in: [first.id, foreign.id] }, deletedAt: null },
      }),
    ).toBe(2);
    const foreignFolder = await folderRepository.create(
      other,
      'bulk-foreign-folder',
      { name: 'Other folder' },
    );
    await expect(
      service.apply(owner, { ids, action: 'MOVE', folderId: foreignFolder.id }),
    ).rejects.toThrow(NotFoundException);
    const folder = await folderRepository.create(owner, 'bulk-folder', {
      name: 'Destination',
    });
    const moved = await service.apply(owner, {
      ids,
      action: 'MOVE',
      folderId: folder.id,
    });
    expect([...moved.changedIds].sort()).toEqual([...ids].sort());
    await expect(
      service.apply(owner, { ids, action: 'MOVE', folderId: folder.id }),
    ).resolves.toEqual({ changedIds: [] });
    expect(
      await prisma.contentVersion.count({ where: { contentId: { in: ids } } }),
    ).toBe(2);
    await service.apply(owner, { ids, action: 'ARCHIVE' });
    expect(
      await prisma.content.count({
        where: { id: { in: ids }, archivedAt: { not: null } },
      }),
    ).toBe(2);
    await service.apply(owner, { ids, action: 'UNARCHIVE' });
    await service.apply(owner, { ids, action: 'TRASH' });
    await expect(
      service.apply(owner, { ids, action: 'TRASH' }),
    ).resolves.toEqual({ changedIds: [] });
    expect(
      await prisma.searchOutboxEvent.count({
        where: { entityId: { in: ids }, operation: 'DELETE' },
      }),
    ).toBe(2);
    await service.apply(owner, { ids, action: 'RESTORE' });
    expect(
      await prisma.content.count({
        where: {
          id: { in: ids },
          deletedAt: null,
          archivedAt: null,
          folderId: folder.id,
        },
      }),
    ).toBe(2);
    expect(
      await prisma.workspaceActivity.count({
        where: { contentId: { in: ids }, kind: 'CONTENT_RESTORED' },
      }),
    ).toBe(2);
  });

  it('serves directed backlinks within the workspace and excludes trashed or foreign content', async () => {
    const user = 'integration-user-a';
    const dto = {
      title: 'Linked note',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    };
    const source = await contentRepository.create('links-source', user, dto);
    const target = await contentRepository.create('links-target', user, dto);
    const foreign = await contentRepository.create(
      'links-foreign',
      'integration-user-b',
      dto,
    );
    const links = new ContentLinksService(prisma);
    await expect(links.create(user, source.id, source.id)).rejects.toThrow(
      'cannot link to itself',
    );
    await expect(links.create(user, source.id, foreign.id)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      prisma.contentLink.create({
        data: {
          id: 'invalid-edge',
          sourceId: source.id,
          targetId: foreign.id,
          workspaceId: source.workspaceId,
        },
      }),
    ).rejects.toThrow();
    await links.create(user, source.id, target.id);
    await links.create(user, source.id, target.id);
    const outgoing = await links.list(user, source.id);
    expect(outgoing.items).toHaveLength(1);
    expect(outgoing.items[0].content.id).toBe(target.id);
    const incoming = await links.list(user, target.id, 'incoming');
    expect(incoming.items[0].content.id).toBe(source.id);
    await expect(
      links.list(user, target.id, 'outgoing', outgoing.items[0].id),
    ).rejects.toThrow('Invalid link cursor');
    const exported = await new PersonalExportService(prisma).export(user);
    expect(exported.toString()).toContain('"links":[{');
    await contentRepository.remove(user, target.id);
    expect((await links.list(user, source.id)).items).toEqual([]);
    await links.remove(user, source.id, target.id);
    expect(
      await prisma.workspaceActivity.count({
        where: {
          contentId: source.id,
          kind: { in: ['CONTENT_LINKED', 'CONTENT_UNLINKED'] },
        },
      }),
    ).toBe(2);
  });

  it('round-trips a portable library with fresh scoped IDs and rolls back unresolved references', async () => {
    const user = 'integration-user-a';
    const recipient = 'integration-user-b';
    const dto = {
      title: 'Portable document',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    };
    const parent = await folderRepository.create(user, 'portable-parent', {
      name: 'Portable folder',
    });
    const source = await contentRepository.create('portable-source', user, {
      ...dto,
      folderId: parent.id,
    });
    const target = await contentRepository.create('portable-target', user, {
      ...dto,
      title: 'Portable target',
    });
    const discarded = await contentRepository.create(
      'portable-discarded',
      user,
      { ...dto, title: 'Removed source' },
    );
    await contentRepository.remove(user, discarded.id);
    await blockRepository.create(user, 'portable-block', {
      contentId: source.id,
      type: BlockType.PARAGRAPH,
      sortOrder: 0,
      data: { text: 'Portable text' },
    });
    await new ContentLinksService(prisma).create(user, source.id, target.id);
    const service = new LibraryTransferService(prisma);
    const bytes = await service.export(user);
    expect(bytes.toString()).not.toContain('Removed source');
    const invalid = Buffer.from(
      JSON.stringify({
        format: 'cortexa.workspace.v1',
        contents: [{ id: 'broken', title: 'Broken', type: 'NOTE' }],
        links: [{ sourceId: 'broken', targetId: target.id }],
      }),
    );
    await expect(service.import(recipient, invalid)).rejects.toThrow(
      'unresolved reference',
    );
    expect(await prisma.folder.count({ where: { userId: recipient } })).toBe(0);
    const result = await service.import(recipient, bytes);
    expect(result.imported).toBe(2);
    const copy = await prisma.content.findFirstOrThrow({
      where: { userId: recipient, title: dto.title },
    });
    expect(copy.id).not.toBe(source.id);
    expect(copy.workspaceId).toBe('integration-workspace-b');
    expect(
      await prisma.contentBlock.findFirst({ where: { contentId: copy.id } }),
    ).toMatchObject({ data: { text: 'Portable text' } });
    const copyLinks = await new ContentLinksService(prisma).list(
      recipient,
      copy.id,
    );
    expect(copyLinks.items[0].content.title).toBe('Portable target');
    expect(copyLinks.items[0].content.id).not.toBe(target.id);
  });

  it('atomically captures a reviewed link and selection without accessing the source URL', async () => {
    const user = 'integration-user-a';
    const capture = new ContentCaptureService(contentRepository);
    await expect(
      capture.capture(user, { title: 'Unsafe', url: 'javascript:alert(1)' }),
    ).rejects.toThrow('HTTP');
    expect(await prisma.content.count({ where: { userId: user } })).toBe(0);
    const saved = await capture.capture(user, {
      title: 'Reference',
      url: 'https://capture.example.test/article#private',
      text: 'Selected excerpt',
    });
    expect(saved.type).toBe(ContentType.BOOKMARK);
    const blocks = await blockRepository.findByContentForUser(user, saved.id);
    expect(blocks.map(({ type, data }) => ({ type, data }))).toEqual([
      {
        type: BlockType.BOOKMARK,
        data: {
          text: 'Reference',
          url: 'https://capture.example.test/article',
        },
      },
      { type: BlockType.PARAGRAPH, data: { text: 'Selected excerpt' } },
    ]);
    await expect(
      blockRepository.findByContentForUser('integration-user-b', saved.id),
    ).rejects.toThrow(NotFoundException);
  });

  it('syncs a source into one workspace note, versions changes and erases credentials on disconnect', async () => {
    const owner = 'integration-user-a';
    const outsider = 'integration-user-b';
    const organizationId = 'integrations-fixture';
    const workspaceId = 'integrations-workspace';
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: 'Integration fixture',
        slug: organizationId,
        members: {
          create: { id: 'integrations-owner', userId: owner, role: 'OWNER' },
        },
        workspaces: {
          create: { id: workspaceId, name: 'Source notes', slug: 'sources' },
        },
      },
    });
    const config = new ConfigService({
      INTEGRATION_CREDENTIAL_KEY: 'd'.repeat(64),
    });
    const integrations = new WorkspaceIntegrationService(prisma, config);
    const worker = new WorkspaceIntegrationWorker(
      prisma,
      contentRepository,
      config,
      logger,
    );
    const token = 'test_integration_token_abc';
    const source = 'https://github.com/cortexa/docs';
    const input = {
      workspaceId,
      provider: 'GITHUB' as const,
      label: 'Release notes',
      target: 'Cortexa/Docs',
      token,
    };
    await expect(
      integrations.connect(outsider, organizationId, input),
    ).rejects.toThrow(NotFoundException);
    const initial = await integrations.connect(owner, organizationId, input);
    const stored = await prisma.workspaceIntegration.findUniqueOrThrow({
      where: { id: initial.id },
    });
    expect(stored.encryptedToken).not.toContain(token);
    expect(initial).not.toHaveProperty('encryptedToken');
    let text = 'Readme revision one';
    let revision = 'one';
    const fetchSource = jest.fn(() =>
      Promise.resolve({ text, revision, source }),
    );
    await expect(worker.processNext(fetchSource)).resolves.toBe(true);
    expect(fetchSource).toHaveBeenCalledWith('GITHUB', 'cortexa/docs', token);
    const first = (await integrations.list(owner, organizationId))
      .connections[0];
    expect(first).toMatchObject({
      status: 'HEALTHY',
      successfulSyncs: 1,
      content: { title: 'Release notes' },
    });
    const contentId = first.content?.id;
    expect(contentId).toBeDefined();
    expect(
      await prisma.contentBlock.findMany({
        where: { contentId },
        orderBy: { sortOrder: 'asc' },
      }),
    ).toMatchObject([{ data: { url: source } }, { data: { text } }]);
    await integrations.sync(owner, organizationId, initial.id);
    await worker.processNext(fetchSource);
    expect(await prisma.contentVersion.count({ where: { contentId } })).toBe(0);
    text = 'Readme revision two';
    revision = 'two';
    await integrations.sync(owner, organizationId, initial.id);
    await worker.processNext(fetchSource);
    expect(await prisma.content.count({ where: { workspaceId } })).toBe(1);
    expect(await prisma.contentVersion.count({ where: { contentId } })).toBe(1);
    expect(
      await prisma.contentBlock.findMany({
        where: { contentId, type: 'PARAGRAPH' },
      }),
    ).toMatchObject([{ data: { text } }]);
    fetchSource.mockRejectedValueOnce(
      new IntegrationSourceError('ACCESS_DENIED'),
    );
    await integrations.sync(owner, organizationId, initial.id);
    await worker.processNext(fetchSource);
    expect(
      (await integrations.list(owner, organizationId)).connections[0],
    ).toMatchObject({
      status: 'DEGRADED',
      lastError: 'ACCESS_DENIED',
      successfulSyncs: 3,
      failedSyncs: 1,
    });
    await integrations.replaceCredentials(
      owner,
      organizationId,
      initial.id,
      'replacement_fixture_token',
    );
    await worker.processNext(fetchSource);
    expect(fetchSource).toHaveBeenLastCalledWith(
      'GITHUB',
      'cortexa/docs',
      'replacement_fixture_token',
    );
    fetchSource.mockRejectedValueOnce(
      new IntegrationSourceError('RATE_LIMITED'),
    );
    await integrations.sync(owner, organizationId, initial.id);
    await worker.processNext(fetchSource);
    const retry = await prisma.workspaceIntegration.findUniqueOrThrow({
      where: { id: initial.id },
    });
    expect(retry).toMatchObject({
      status: 'DEGRADED',
      lastError: 'RATE_LIMITED',
      consecutiveFailures: 1,
    });
    expect(retry.availableAt.getTime()).toBeGreaterThan(Date.now());
    await expect(worker.processNext(fetchSource)).resolves.toBe(false);
    await prisma.workspaceIntegration.update({
      where: { id: initial.id },
      data: { availableAt: new Date(0) },
    });
    await expect(worker.processNext(fetchSource)).resolves.toBe(true);
    expect(
      (await integrations.list(owner, organizationId)).connections[0],
    ).toMatchObject({ status: 'HEALTHY', lastError: null });
    await integrations.disconnect(owner, organizationId, initial.id);
    expect(
      await prisma.workspaceIntegration.findUnique({
        where: { id: initial.id },
      }),
    ).toMatchObject({ encryptedToken: null, status: 'DISCONNECTED' });
    await expect(worker.processNext(fetchSource)).resolves.toBe(false);
  }, 15_000);

  it('queues only authorized webhook activity, retries and replays with a stable signed delivery ID', async () => {
    const owner = 'integration-user-a';
    const outsider = 'integration-user-b';
    const organizationId = 'webhook-org';
    const workspaceId = 'webhook-workspace';
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: 'Webhook fixture',
        slug: organizationId,
        members: {
          create: { id: 'webhook-owner', userId: owner, role: 'OWNER' },
        },
        workspaces: {
          create: {
            id: workspaceId,
            name: 'Webhook workspace',
            slug: 'events',
          },
        },
      },
    });
    const config = new ConfigService({
      INTEGRATION_CREDENTIAL_KEY: 'a'.repeat(64),
    });
    const webhooks = new WorkspaceWebhookService(prisma, config);
    const worker = new WorkspaceWebhookWorker(prisma, config, logger);
    const input = {
      workspaceId,
      label: 'Audit consumer',
      url: 'https://receivers.example.com/hook',
      eventKinds: ['CONTENT_CREATED'] as const,
    };
    await expect(
      webhooks.create(outsider, organizationId, {
        ...input,
        eventKinds: [...input.eventKinds],
      }),
    ).rejects.toThrow(NotFoundException);
    const { endpoint, secret } = await webhooks.create(owner, organizationId, {
      ...input,
      eventKinds: [...input.eventKinds],
    });
    const found = await prisma.webhookEndpoint.findUniqueOrThrow({
      where: { id: endpoint.id },
    });
    expect(found.encryptedConfig).not.toContain(secret);
    expect(found.encryptedConfig).not.toContain('receivers.example.com');
    const add = (id: string) =>
      workspaceContext.run(
        { id: workspaceId, organizationId, userId: owner },
        () =>
          contentRepository.create(id, owner, {
            title: 'Private payload excluded',
            type: ContentType.NOTE,
            visibility: Visibility.PRIVATE,
          }),
      );
    await contentRepository.create('webhook-other', owner, {
      title: 'Personal',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    });
    expect(await prisma.webhookDelivery.count()).toBe(0);
    await add('webhook-content');
    const [queued] = await webhooks.deliveries(
      owner,
      organizationId,
      endpoint.id,
    );
    const replies: number[] = [503, 400, 204];
    const send = jest.fn(
      (_url: string, body: string, headers: Record<string, string>) => {
        expect(body).not.toContain('Private payload excluded');
        expect(headers['X-Cortexa-Delivery']).toBe(queued.id);
        expect(headers['X-Cortexa-Signature']).toBe(
          'v1=' +
            createHmac('sha256', secret)
              .update(`${headers['X-Cortexa-Timestamp']}.${queued.id}.${body}`)
              .digest('hex'),
        );
        return Promise.resolve(replies.shift() ?? 500);
      },
    );
    await expect(worker.processNext(send)).resolves.toBe(true);
    expect(
      (await webhooks.deliveries(owner, organizationId, endpoint.id))[0],
    ).toMatchObject({ status: 'PENDING', attempts: 1, statusCode: 503 });
    await prisma.webhookDelivery.update({
      where: { id: queued.id },
      data: { availableAt: new Date(0) },
    });
    await expect(worker.processNext(send)).resolves.toBe(true);
    expect(
      (await webhooks.deliveries(owner, organizationId, endpoint.id))[0],
    ).toMatchObject({ status: 'FAILED', attempts: 2, statusCode: 400 });
    await expect(
      webhooks.replay(outsider, organizationId, endpoint.id, queued.id),
    ).rejects.toThrow(NotFoundException);
    await webhooks.replay(owner, organizationId, endpoint.id, queued.id);
    await expect(worker.processNext(send)).resolves.toBe(true);
    expect(
      (await webhooks.deliveries(owner, organizationId, endpoint.id))[0],
    ).toMatchObject({ status: 'DELIVERED', id: queued.id });
    expect(send).toHaveBeenCalledTimes(3);
    await add('webhook-other-active');
    await webhooks.revoke(owner, organizationId, endpoint.id);
    const delivered = await webhooks.deliveries(
      owner,
      organizationId,
      endpoint.id,
    );
    expect(delivered.map(({ status }) => status)).toContain('CANCELLED');
    expect(await worker.processNext(send)).toBe(false);
    expect(
      await prisma.webhookEndpoint.findUnique({ where: { id: endpoint.id } }),
    ).toMatchObject({ encryptedConfig: null });
  }, 15_000);

  it('enforces the workspace, scopes, expiration, rotation and revocation of developer API keys', async () => {
    const owner = 'integration-user-a';
    const member = 'integration-user-b';
    const organizationId = 'developer-fixture';
    const keyWorkspace = 'developer-workspace';
    const sibling = 'developer-sibling';
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: 'Developer team',
        slug: organizationId,
        members: {
          create: [
            { id: 'developer-owner', userId: owner, role: 'OWNER' },
            { id: 'developer-member', userId: member, role: 'MEMBER' },
          ],
        },
        workspaces: {
          create: [
            { id: keyWorkspace, name: 'API workspace', slug: 'api' },
            { id: sibling, name: 'Sibling workspace', slug: 'sibling' },
          ],
        },
      },
    });
    const seed = (id: string, workspaceId: string) =>
      workspaceContext.run(
        { id: workspaceId, organizationId, userId: owner },
        () =>
          contentRepository.create(id, owner, {
            title: id,
            type: ContentType.NOTE,
            visibility: Visibility.PRIVATE,
          }),
      );
    await seed('accessible-api-document', keyWorkspace);
    await seed('outside-api-document', sibling);
    const keys = new WorkspaceApiKeyService(prisma);
    const input = {
      workspaceId: keyWorkspace,
      label: 'Server reader',
      scopes: ['CONTENT_READ'] as const,
      lifetimeDays: 7,
    };
    await expect(
      keys.create(member, organizationId, {
        ...input,
        scopes: [...input.scopes],
      }),
    ).rejects.toThrow('administrators');
    const created = await keys.create(owner, organizationId, {
      ...input,
      scopes: [...input.scopes],
    });
    expect((await keys.list(owner, organizationId))[0]).not.toHaveProperty(
      'secret',
    );
    expect((await keys.list(owner, organizationId))[0]).not.toHaveProperty(
      'digest',
    );
    const module = await Test.createTestingModule({
      controllers: [DeveloperController],
      providers: [
        WorkspaceApiKeyGuard,
        { provide: WorkspaceApiKeyService, useValue: keys },
        {
          provide: ContentService,
          useValue: new ContentService(
            contentRepository,
            new IdService(),
            logger,
          ),
        },
        {
          provide: ContentCaptureService,
          useValue: new ContentCaptureService(contentRepository),
        },
        { provide: SearchService, useValue: {} },
      ],
    }).compile();
    const app = module.createNestApplication<INestApplication<App>>();
    app.enableVersioning({ type: VersioningType.URI });
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
    try {
      const http = request(app.getHttpServer());
      await http.get('/v1/developer/content').expect(401);
      await http
        .get('/v1/developer/content/accessible-api-document')
        .set('X-API-Key', created.secret)
        .set('X-Workspace-Id', sibling)
        .expect(200);
      await http
        .get('/v1/developer/content/outside-api-document')
        .set('X-API-Key', created.secret)
        .expect(404);
      await http
        .post('/v1/developer/capture')
        .set('X-API-Key', created.secret)
        .send({ title: 'Scope denied', text: 'Private' })
        .expect(403);
      expect((await keys.list(owner, organizationId))[0].requests).toBe(2);
      const rotated = await keys.rotate(owner, organizationId, created.id);
      await http
        .get('/v1/developer/content')
        .set('X-API-Key', created.secret)
        .expect(401);
      await http
        .get('/v1/developer/content')
        .set('X-API-Key', rotated.secret)
        .expect(200);
      await prisma.workspaceApiKey.update({
        where: { id: rotated.id },
        data: { createdAt: new Date(0), expiresAt: new Date(1000) },
      });
      await http
        .get('/v1/developer/content')
        .set('X-API-Key', rotated.secret)
        .expect(401);
      const writer = await keys.create(owner, organizationId, {
        ...input,
        scopes: ['CONTENT_WRITE'],
      });
      await http
        .post('/v1/developer/capture')
        .set('X-API-Key', writer.secret)
        .send({ title: 'API note', text: 'Approved workspace note' })
        .expect(201);
      expect(
        await prisma.content.count({
          where: { title: 'API note', workspaceId: keyWorkspace },
        }),
      ).toBe(1);
      await keys.revoke(owner, organizationId, writer.id);
      await http
        .post('/v1/developer/capture')
        .set('X-API-Key', writer.secret)
        .send({ title: 'Revoked key', text: 'No write' })
        .expect(401);
      expect(
        await prisma.auditLog.count({
          where: { organizationId, action: 'API_KEY_REVOKED' },
        }),
      ).toBe(1);
    } finally {
      await app.close();
    }
  }, 15_000);

  it('meters provider tokens, preserves estimates for unknown counts and enforces organization-wide AI limits', async () => {
    const user = 'integration-user-a';
    const organizationId = 'meter-organization';
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: 'Meter organization',
        slug: organizationId,
        members: { create: { id: 'meter-owner', userId: user, role: 'OWNER' } },
        workspaces: {
          create: [
            { id: 'meter-one', name: 'One', slug: 'one' },
            { id: 'meter-two', name: 'Two', slug: 'two' },
          ],
        },
      },
    });
    const config = new ConfigService({
      WORKSPACE_AI_MAX_TOKENS_PER_DAY: 1024,
      EMBEDDING_API_KEY: 'meter-fixture',
      RESEARCH_EMBEDDING_RATE_MICRO_USD: 200_000,
    });
    const meter = new AiUsageService(prisma, config);
    const provider = new OpenAICompatibleEmbeddingProvider(config, meter);
    const fetchStub = jest.spyOn(global, 'fetch').mockResolvedValueOnce(
      Response.json({
        usage: { prompt_tokens: 12, total_tokens: 12 },
        data: [{ index: 0, embedding: Array.from({ length: 1536 }, () => 0) }],
      }),
    );
    try {
      await expect(
        provider.embed(['Document for billing'], { workspaceId: 'meter-one' }),
      ).resolves.toHaveLength(1);
      const chat = await workspaceContext.run(
        { userId: user, organizationId, id: 'meter-two' },
        () =>
          meter.reserve({ userId: user }, 'CHAT', { input: 700, output: 300 }),
      );
      await expect(
        provider.embed(['An additional billing request'], {
          workspaceId: 'meter-one',
        }),
      ).rejects.toThrow('token budget');
      expect(fetchStub).toHaveBeenCalledTimes(1);
      await expect(meter.overview(organizationId)).resolves.toMatchObject({
        inputTokens: 712,
        outputTokens: 300,
        requests: 2,
        estimatedRequests: 1,
        tokenLimit: 1024,
      });
      const usage = providerUsage(
        { usage: { prompt_tokens: 80, completion_tokens: 20 } },
        'CHAT',
      );
      await meter.settle(chat, usage);
      await meter.settle(chat, { input: 900, output: 0 });
      await expect(meter.overview(organizationId)).resolves.toMatchObject({
        inputTokens: 92,
        outputTokens: 20,
        requests: 2,
        estimatedRequests: 0,
        costMicroUsd: 163,
      });
      await expect(
        meter.overview('foreign-organization'),
      ).resolves.toMatchObject({ requests: 0 });
    } finally {
      fetchStub.mockRestore();
    }
  });

  it('exposes billing only to authorized roles and reconciles signed callbacks idempotently from canonical state', async () => {
    const owner = 'integration-user-a';
    const admin = 'integration-user-b';
    const organizationId = 'billing-fixture';
    const workspaces = ['billing-home', 'billing-second'];
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: 'Billing fixture',
        slug: organizationId,
        members: {
          create: [
            { id: 'billing-owner', userId: owner, role: 'OWNER' },
            { id: 'billing-admin', userId: admin, role: 'ADMIN' },
          ],
        },
        workspaces: {
          create: workspaces.map((id) => ({ id, name: id, slug: id })),
        },
      },
    });
    const secret = 'whsec_billing_fixture';
    const config = new ConfigService({
      BILLING_STRIPE_SECRET_KEY: 'sk_test_fixture',
      BILLING_STRIPE_WEBHOOK_SECRET: secret,
      BILLING_STRIPE_PRO_PRICE_ID: 'price_pro',
      BILLING_APP_ORIGIN: 'https://cortexa.example.test',
      BILLING_TRIAL_DAYS: 7,
    });
    const stripe = new StripeGateway(config);
    const billing = new BillingService(prisma, stripe, config);
    const worker = new BillingReconcileWorker(prisma, stripe, logger);
    let status = 'trialing';
    let sessionCreates = 0;
    const now = Math.floor(Date.now() / 1000);
    const customer = 'cus_fixture';
    const session = {
      id: 'cs_test_fixture',
      status: 'open',
      url: 'https://checkout.stripe.com/c/pay/fixture',
    };
    const reply = (data: unknown) => Promise.resolve(Response.json(data));
    const provider = jest
      .spyOn(global, 'fetch')
      .mockImplementation((request, options) => {
        const url =
          request instanceof URL
            ? request
            : new URL(typeof request === 'string' ? request : request.url);
        if (url.pathname === '/v1/customers') return reply({ id: customer });
        if (url.pathname === '/v1/checkout/sessions') {
          sessionCreates++;
          const params = options?.body;
          expect(
            params instanceof URLSearchParams &&
              params.get('subscription_data[trial_period_days]'),
          ).toBe('7');
          return reply(session);
        }
        if (url.pathname === '/v1/checkout/sessions/cs_test_fixture')
          return reply(session);
        if (url.pathname === '/v1/billing_portal/sessions')
          return reply({ url: 'https://billing.stripe.com/p/session/fixture' });
        if (url.pathname === '/v1/subscriptions')
          return reply({
            data: [
              {
                id: 'sub_fixture',
                customer,
                status,
                created: now,
                trial_end: now + 600,
                items: {
                  data: [
                    {
                      price: { id: 'price_pro' },
                      quantity: 1,
                      current_period_end: now + 3600,
                    },
                  ],
                },
              },
            ],
          });
        if (url.pathname === '/v1/invoices')
          return reply({
            data: [
              {
                id: 'in_fixture',
                customer,
                number: 'ATLAS-001',
                currency: 'usd',
                status: 'paid',
                amount_due: 2000,
                amount_paid: 2000,
                created: now,
              },
            ],
          });
        return Promise.resolve(new Response(null, { status: 404 }));
      });
    function event(id: string, type: string) {
      const body = Buffer.from(
        JSON.stringify({
          id,
          type,
          livemode: false,
          object: 'event',
          data: { object: { customer } },
        }),
      );
      const timestamp = Math.floor(Date.now() / 1000);
      const digest = createHmac('sha256', secret)
        .update(`${timestamp}.`)
        .update(body)
        .digest('hex');
      return billing.webhook(body, `t=${timestamp},v1=${digest}`);
    }
    try {
      await expect(
        billing.overview(admin, organizationId),
      ).resolves.toMatchObject({ plan: 'FREE', canManage: false });
      await expect(
        billing.checkout(admin, organizationId, 'PRO'),
      ).rejects.toThrow('permission');
      await expect(billing.portal(admin, organizationId)).rejects.toThrow(
        'permission',
      );
      expect(provider).not.toHaveBeenCalled();
      await expect(
        billing.checkout(owner, organizationId, 'PRO'),
      ).resolves.toEqual({ url: session.url });
      await expect(
        billing.checkout(owner, organizationId, 'PRO'),
      ).resolves.toEqual({ url: session.url });
      expect(sessionCreates).toBe(1);
      await event('evt_checkout_fixture', 'checkout.session.completed');
      await event('evt_checkout_fixture', 'checkout.session.completed');
      expect(await prisma.billingWebhookEvent.count()).toBe(1);
      await expect(worker.processNext()).resolves.toBe(true);
      expect(await billing.overview(owner, organizationId)).toMatchObject({
        plan: 'PRO',
        status: 'trialing',
        canStartCheckout: false,
        invoices: [{ number: 'ATLAS-001' }],
      });
      status = 'active';
      await event('evt_renewal_fixture', 'invoice.paid');
      await worker.processNext();
      await event('evt_out_of_order_fixture', 'customer.subscription.deleted');
      await worker.processNext();
      expect(await billing.overview(owner, organizationId)).toMatchObject({
        plan: 'PRO',
        status: 'active',
      });
      const day = new Date();
      day.setUTCHours(0, 0, 0, 0);
      await prisma.workspaceDocumentUsage.createMany({
        data: workspaces.map((workspaceId) => ({
          workspaceId,
          day,
          jobs: 125,
        })),
      });
      expect(await billing.overview(admin, organizationId)).toMatchObject({
        usage: { jobsUsed: 250, jobsPerDay: 2000 },
      });
      await expect(billing.portal(owner, organizationId)).resolves.toEqual({
        url: 'https://billing.stripe.com/p/session/fixture',
      });
      status = 'past_due';
      await event('evt_failed_fixture', 'invoice.payment_failed');
      await worker.processNext();
      expect(await billing.overview(owner, organizationId)).toMatchObject({
        plan: 'FREE',
        status: 'past_due',
        usage: { jobsUsed: 250, jobsPerDay: 250 },
      });
      await prisma.organizationMember.update({
        where: { id: 'billing-admin' },
        data: { role: 'MEMBER' },
      });
      await expect(billing.overview(admin, organizationId)).rejects.toThrow(
        'permission',
      );
      expect(
        await prisma.billingWebhookEvent.count({
          where: { completedAt: { not: null } },
        }),
      ).toBe(4);
    } finally {
      provider.mockRestore();
    }
  }, 15_000);

  it('requires approval, retries a transient provider failure, and returns only current workspace research evidence', async () => {
    const user = 'integration-user-a';
    const outsider = 'integration-user-b';
    const document = await contentRepository.create('research-doc', user, {
      title: 'Atlas decisions',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    });
    const attachment = await attachmentRepository.createUploaded(
      user,
      'research-file',
      {
        contentId: document.id,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        path: `attachments/${user}/${document.id}/research-file.txt`,
        originalFileName: 'atlas.txt',
        extension: 'txt',
        mimeType: 'text/plain',
        size: 31,
      },
    );
    const digest = 'a'.repeat(64);
    await prisma.attachment.update({
      where: { id: attachment.id },
      data: {
        scanState: 'CLEAN',
        scanDigest: digest,
        processingStatus: 'COMPLETED',
      },
    });
    const text = 'Atlas will launch in September.';
    const chunkId = 'research-atlas-evidence';
    await prisma.documentChunk.create({
      data: {
        id: chunkId,
        contentId: document.id,
        attachmentId: attachment.id,
        chunkIndex: 0,
        text,
        characterCount: text.length,
        endOffset: text.length,
      },
    });
    const vector = Array.from({ length: 1536 }, (_, index) =>
      Number(index === 0),
    );
    await prisma.$executeRaw`
      INSERT INTO "ChunkEmbedding" ("id", "chunkId", "userId", "provider", "model", "embedding", "updatedAt")
      VALUES ('research-atlas-vector', ${chunkId}, ${user}, 'test', 'test', ${JSON.stringify(vector)}::vector, NOW())
    `;
    const search = new SearchRepository({} as OpenSearchService, prisma, {
      dimensions: 1536,
      providerName: 'test',
      model: 'test',
      isConfigured: () => true,
      embed: () => Promise.resolve([vector]),
    });
    const measuredAt = performance.now();
    const ranked = await search.retrieveRelevantChunks(
      user,
      'Atlas launch date',
    );
    expect(
      evaluateRetrieval(
        [
          {
            relevance: { [chunkId]: 3 },
            results: ranked.map((result) => result.chunkId),
            latencyMs: performance.now() - measuredAt,
            claims: [{ citations: [chunkId], supportingSources: [chunkId] }],
          },
        ],
        1,
      ),
    ).toMatchObject({
      recallAtK: 1,
      precisionAtK: 1,
      meanReciprocalRank: 1,
      ndcgAtK: 1,
      citationCorrectness: 1,
      groundedClaimRate: 1,
    });
    const research = new ResearchWorkflowService(prisma);
    const assistant = new KnowledgeAssistantService(
      search,
      new ConfigService({ AI_CHAT_API_KEY: 'research-fixture' }),
    );
    const worker = new ResearchWorkflowWorker(
      prisma,
      search,
      assistant,
      logger,
    );
    const run = await research.create(user, 'What is the Atlas launch date?', [
      'launch timing',
    ]);
    await expect(worker.processNext()).resolves.toBe(false);
    await expect(research.approve(outsider, run.id)).rejects.toThrow(
      NotFoundException,
    );
    await expect(research.detail(outsider, run.id)).rejects.toThrow(
      NotFoundException,
    );
    await research.approve(user, run.id);
    const provider = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({ choices: [{ message: { content: `${text} [S1]` } }] }),
      );
    try {
      await expect(worker.processNext()).resolves.toBe(true);
      await expect(research.detail(user, run.id)).resolves.toMatchObject({
        status: 'QUEUED',
        attempts: 1,
      });
      await prisma.researchRun.update({
        where: { id: run.id },
        data: { availableAt: new Date(0) },
      });
      await expect(worker.processNext()).resolves.toBe(true);
      expect(provider).toHaveBeenCalledTimes(2);
      const result = await research.detail(user, run.id);
      expect(result).toMatchObject({
        status: 'COMPLETED',
        attempts: 2,
        result: {
          answer: `${text} [S1]`,
          citations: [{ chunkId, attachmentId: attachment.id }],
        },
      });
      expect(result.events.map(({ stage }) => stage)).toEqual([
        'AWAITING_APPROVAL',
        'APPROVED',
        'SEARCHING',
        'SYNTHESIZING',
        'RETRY_QUEUED',
        'SEARCHING',
        'SYNTHESIZING',
        'COMPLETED',
      ]);
      const cancelled = await research.create(user, 'Confirm Atlas timing');
      const noBudget = new ResearchWorkflowService(
        prisma,
        new ConfigService({ RESEARCH_DAILY_MAX_MICRO_USD: 1 }),
      );
      await expect(noBudget.approve(user, cancelled.id)).rejects.toThrow(
        'today’s research limit',
      );
      await research.approve(user, cancelled.id);
      provider.mockImplementationOnce(async () => {
        await research.cancel(user, cancelled.id);
        return Response.json({
          choices: [{ message: { content: 'Late result [S1]' } }],
        });
      });
      await expect(worker.processNext()).resolves.toBe(true);
      await expect(research.detail(user, cancelled.id)).resolves.toMatchObject({
        status: 'CANCELLED',
        result: null,
      });
      await prisma.attachment.update({
        where: { id: attachment.id },
        data: { scanState: 'QUARANTINED', scanDigest: null },
      });
      await expect(research.detail(user, run.id)).resolves.toMatchObject({
        result: null,
        sourcesChanged: true,
      });
    } finally {
      provider.mockRestore();
    }
  }, 15_000);

  it('enforces explicit memory consent, retention, scoped edits and personal export', async () => {
    const user = 'integration-user-a';
    const outsider = 'integration-user-b';
    const memory = new AssistantMemoryService(prisma);
    await expect(memory.list(user)).resolves.toEqual({
      preference: { enabled: false, retentionDays: 30 },
      memories: [],
    });
    await expect(memory.create(user, 'Atlas approved style')).rejects.toThrow(
      'Enable memory',
    );
    await memory.preferences(user, { enabled: true, retentionDays: 30 });
    const saved = await memory.create(user, 'Atlas approved style');
    await expect(
      memory.edit(outsider, saved.id, 'Foreign update'),
    ).rejects.toThrow(NotFoundException);
    await expect(memory.remove(outsider, saved.id)).rejects.toThrow(
      NotFoundException,
    );
    await memory.edit(user, saved.id, 'Atlas compact style');
    const exported = (
      await new PersonalExportService(prisma).export(user)
    ).toString('utf8');
    expect(exported).toContain('Atlas compact style');
    await memory.preferences(user, { enabled: false, retentionDays: 7 });
    await expect(memory.relevant(user, 'Atlas style')).resolves.toEqual([]);
    await expect(memory.list(user)).resolves.toMatchObject({
      memories: [{ text: 'Atlas compact style' }],
    });
    await prisma.assistantMemory.update({
      where: { id: saved.id },
      data: { expiresAt: new Date(0) },
    });
    await expect(memory.list(user)).resolves.toMatchObject({ memories: [] });
    await expect(
      new MemoryRetentionWorker(prisma, logger).prune(),
    ).resolves.toBe(1);
    expect(
      await prisma.assistantMemory.count({ where: { id: saved.id } }),
    ).toBe(0);
  });

  it('enforces workspace quotas across concurrent uploads, retained files and processing retries', async () => {
    const user = 'integration-user-a';
    const outsider = 'integration-user-b';
    for (const id of ['quota-first', 'quota-second']) {
      await contentRepository.create(id, user, {
        title: id,
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      });
    }
    const buffer = Buffer.from('quota upload');
    const file = {
      originalname: 'quota.txt',
      mimetype: 'text/plain',
      buffer,
      size: buffer.length,
    } as Express.Multer.File;
    const upload = jest.fn().mockResolvedValue(undefined);
    const service = new AttachmentService(
      attachmentRepository,
      new IdService(),
      { upload } as unknown as CloudflareR2Service,
      logger,
      new ConfigService({
        WORKSPACE_ATTACHMENT_MAX_BYTES: buffer.length,
        WORKSPACE_DOCUMENT_JOBS_PER_DAY: 2,
      }),
    );
    const attempts = await Promise.allSettled([
      service.upload(user, file, { contentId: 'quota-first' }),
      service.upload(user, file, { contentId: 'quota-second' }),
    ]);
    const [accepted] = attempts.flatMap((attempt) =>
      attempt.status === 'fulfilled' ? [attempt.value] : [],
    );
    expect(attempts.map((attempt) => attempt.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(upload).toHaveBeenCalledTimes(1);
    const digest = createHash('sha256').update(buffer).digest('hex');
    await prisma.attachment.update({
      where: { id: accepted.id },
      data: {
        scanState: 'CLEAN',
        scanDigest: digest,
        processingStatus: 'FAILED',
      },
    });
    await service.retryProcessing(user, accepted.id);
    await prisma.attachment.update({
      where: { id: accepted.id },
      data: { processingStatus: 'FAILED' },
    });
    await expect(service.retryProcessing(user, accepted.id)).rejects.toThrow(
      'processing limit',
    );
    await attachmentRepository.delete(user, accepted.id);
    await expect(service.quotaUsage(user)).resolves.toMatchObject({
      usedBytes: buffer.length,
      jobsUsed: 2,
      jobsPerDay: 2,
    });
    await expect(service.quotaUsage(outsider)).resolves.toMatchObject({
      usedBytes: 0,
      jobsUsed: 0,
    });
  });

  it('resumes a partial attachment batch without duplicating uploads or exposing progress across tenants', async () => {
    const user = 'integration-user-a';
    const outsider = 'integration-user-b';
    const document = await contentRepository.create('batch-document', user, {
      title: 'Batch document',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    });
    const file = (name: string) => {
      const buffer = Buffer.from('text for ingestion');
      return {
        originalname: name,
        mimetype: 'text/plain',
        buffer,
        size: buffer.length,
      } as Express.Multer.File;
    };
    const first = file('first.txt');
    const second = file('second.txt');
    const upload = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('storage outage'))
      .mockResolvedValueOnce(undefined);
    const storage = { upload } as unknown as CloudflareR2Service;
    const service = new AttachmentBatchService(
      prisma,
      new AttachmentService(
        attachmentRepository,
        new IdService(),
        storage,
        logger,
      ),
    );
    const batch = await service.create(
      user,
      document.id,
      [first, second].map(({ originalname, size }) => ({
        name: originalname,
        size,
      })),
    );
    await expect(service.list(outsider, document.id)).resolves.toEqual([]);
    await expect(
      service.upload(outsider, document.id, batch.id, 0, first),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.upload(user, document.id, batch.id, 1, first),
    ).rejects.toThrow('must match');
    expect(upload).not.toHaveBeenCalled();
    const result = await service.upload(user, document.id, batch.id, 0, first);
    await expect(
      service.upload(user, document.id, batch.id, 0, first),
    ).resolves.toEqual(result);
    await expect(
      service.upload(user, document.id, batch.id, 1, second),
    ).rejects.toThrow('storage outage');
    const [partial] = await service.list(user, document.id);
    expect(partial.items[0].attachment).toMatchObject({
      id: result.id,
      scanState: 'PENDING',
      processingStatus: 'PENDING',
    });
    expect(partial.items[1].failedAt).toBeInstanceOf(Date);
    expect(partial.items[1].attachment).toBeNull();
    const recovered = await service.upload(
      user,
      document.id,
      batch.id,
      1,
      second,
    );
    await prisma.attachment.update({
      where: { id: recovered.id },
      data: { processingStatus: 'PROCESSING' },
    });
    const [complete] = await service.list(user, document.id);
    expect(complete.items[1]).toMatchObject({
      failedAt: null,
      attachment: { id: recovered.id, processingStatus: 'PROCESSING' },
    });
    expect(upload).toHaveBeenCalledTimes(3);
    expect(
      await prisma.attachment.count({ where: { contentId: document.id } }),
    ).toBe(2);
    expect(await prisma.documentProcessingOutboxEvent.count()).toBe(2);
  });

  it('inspects dead letters without returning provider errors and audits one scoped replay', async () => {
    const user = 'integration-user-a';
    const document = await contentRepository.create(
      'dead-letter-document',
      user,
      {
        title: 'Dead letter document',
        type: ContentType.PDF,
        visibility: Visibility.PRIVATE,
      },
    );
    const attachment = await attachmentRepository.createUploaded(
      user,
      'dead-letter-attachment',
      {
        contentId: document.id,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        path: `attachments/${user}/${document.id}/dead-letter-attachment.pdf`,
        extension: 'pdf',
        originalFileName: 'document.pdf',
        mimeType: 'application/pdf',
        size: 10,
      },
    );
    const [event] = await prisma.documentProcessingOutboxEvent.findMany();
    await prisma.documentProcessingOutboxEvent.update({
      where: { id: event.id },
      data: {
        status: 'DEAD_LETTER',
        attempts: 12,
        lastError: 'private provider error',
      },
    });
    const inspect = await inspectDeadLetters(prisma, 10);
    expect(inspect).toHaveLength(1);
    expect(inspect[0]).toMatchObject({
      id: event.id,
      attachmentId: attachment.id,
      attempts: 12,
    });
    expect(inspect[0]).not.toHaveProperty('lastError');
    const replay = {
      eventId: event.id,
      actor: 'test operator',
      reason: 'Queue recovered',
    };
    await prisma.attachment.update({
      where: { id: attachment.id },
      data: { scanState: 'QUARANTINED' },
    });
    await expect(replayDeadLetter(prisma, replay)).rejects.toThrow(
      'no longer eligible',
    );
    await prisma.attachment.update({
      where: { id: attachment.id },
      data: { scanState: 'PENDING' },
    });
    await replayDeadLetter(prisma, replay);
    await expect(replayDeadLetter(prisma, replay)).rejects.toThrow(
      'DEAD_LETTER state',
    );
    await expect(inspectDeadLetters(prisma, 10)).resolves.toEqual([]);
    expect(
      await prisma.documentProcessingOutboxReplayAudit.count({
        where: { eventId: event.id, actor: replay.actor, previousAttempts: 12 },
      }),
    ).toBe(1);
  });

  it('renders only exact approved bytes and hides stale or quarantined thumbnails', async () => {
    const user = 'integration-user-a';
    const file = Buffer.from('preview source bytes');
    const digest = createHash('sha256').update(file).digest('hex');
    const document = await contentRepository.create('visual-document', user, {
      title: 'Visual document',
      type: ContentType.PDF,
      visibility: Visibility.PRIVATE,
    });
    for (const id of ['visual-clean', 'visual-pending', 'visual-replaced']) {
      await attachmentRepository.createUploaded(user, id, {
        contentId: document.id,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        path: `attachments/${user}/${document.id}/${id}.pdf`,
        extension: 'pdf',
        originalFileName: 'source.pdf',
        mimeType: 'application/pdf',
        size: file.length,
      });
      if (id !== 'visual-pending') {
        await prisma.attachment.update({
          where: { id },
          data: { scanState: 'CLEAN', scanDigest: digest },
        });
      }
    }
    const downloadStream = jest.fn((key: string) =>
      Promise.resolve({
        body: Readable.from([
          key.endsWith('visual-clean.pdf') ? file : Buffer.alloc(file.length),
        ]),
        length: file.length,
      }),
    );
    const storage = { downloadStream } as unknown as CloudflareR2Service;
    const worker = new DocumentPreviewWorker(prisma, storage, logger);
    const render = jest.fn().mockResolvedValue({
      thumbnail: Buffer.from('thumb'),
      preview: Buffer.from('preview'),
    });
    await expect(worker.processNext(render)).resolves.toBe(true);
    await expect(worker.processNext(render)).resolves.toBe(true);
    await expect(worker.processNext(render)).resolves.toBe(false);
    expect(downloadStream).toHaveBeenCalledTimes(2);
    expect(render).toHaveBeenCalledTimes(1);
    await prisma.documentChunk.create({
      data: {
        id: 'visual-approved-chunk',
        attachmentId: 'visual-clean',
        contentId: document.id,
        chunkIndex: 0,
        text: 'Invoice amount due and subtotal',
        startOffset: 0,
        endOffset: 31,
        characterCount: 31,
      },
    });
    await prisma.attachment.update({
      where: { id: 'visual-clean' },
      data: { processingStatus: 'COMPLETED' },
    });
    await expect(worker.classifyNext()).resolves.toBe(true);
    await expect(worker.classifyNext()).resolves.toBe(false);
    expect(
      await prisma.attachment.findUniqueOrThrow({
        where: { id: 'visual-clean' },
      }),
    ).toMatchObject({ classification: 'INVOICE' });
    const organization = new DocumentOrganizationService(
      prisma,
      new IdService(),
    );
    const [suggestion] = await organization.suggestions(user, document.id);
    expect(suggestion.name).toBe('Finance');
    await expect(
      organization.suggestions('integration-user-b', document.id),
    ).resolves.toEqual([]);
    await expect(
      organization.review(
        'integration-user-b',
        document.id,
        suggestion.id,
        'ACCEPT',
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(
      organization.classify('integration-user-b', 'visual-clean', 'GENERAL'),
    ).rejects.toThrow(NotFoundException);
    await organization.classify(user, 'visual-clean', 'AGREEMENT');
    await organization.review(
      user,
      document.id,
      suggestion.id,
      'ACCEPT',
      'Accounts payable',
    );
    expect(
      await new TagRepository(prisma).findForContent(user, document.id),
    ).toMatchObject([{ name: 'Accounts payable' }]);
    await expect(organization.suggestions(user, document.id)).resolves.toEqual(
      [],
    );
    await expect(
      organization.review(user, document.id, suggestion.id, 'ACCEPT'),
    ).rejects.toThrow('already reviewed');
    expect(
      await attachmentRepository.findVisualForUser(
        'integration-user-b',
        'visual-clean',
        'thumbnail',
      ),
    ).toBeNull();
    const thumbnail = await attachmentRepository.findVisualForUser(
      user,
      'visual-clean',
      'thumbnail',
    );
    expect(thumbnail && Buffer.from(thumbnail).toString()).toBe('thumb');
    expect(
      await attachmentRepository.findVisualForUser(
        user,
        'visual-replaced',
        'preview',
      ),
    ).toBeNull();
    await prisma.attachment.update({
      where: { id: 'visual-clean' },
      data: { scanDigest: 'b'.repeat(64) },
    });
    expect(
      await attachmentRepository.findVisualForUser(
        user,
        'visual-clean',
        'preview',
      ),
    ).toBeNull();
    await prisma.attachment.update({
      where: { id: 'visual-clean' },
      data: {
        scanState: 'QUARANTINED',
        scanDigest: null,
        classification: null,
        classificationOverride: null,
      },
    });
    expect(
      await attachmentRepository.findVisualForUser(
        user,
        'visual-clean',
        'preview',
      ),
    ).toBeNull();
    await attachmentRepository.delete(user, 'visual-clean');
    expect(
      await prisma.attachmentVisualPreview.count({
        where: { attachmentId: 'visual-clean' },
      }),
    ).toBe(0);
  });

  it('supports owner-scoped trash, restore, and search re-indexing for content and folders', async () => {
    const content = await contentRepository.create(
      'integration-content-trash',
      'integration-user-a',
      {
        title: 'Recoverable note',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      },
    );
    await contentRepository.remove('integration-user-a', content.id);

    await expect(
      contentRepository.findById('integration-user-a', content.id),
    ).rejects.toThrow(NotFoundException);

    const deletedContent = await contentRepository.findTrash(
      'integration-user-a',
      0,
      10,
    );
    expect(deletedContent.map((item) => item.id)).toContain(content.id);
    expect(await contentRepository.countTrash('integration-user-a')).toBe(1);

    await expect(
      contentRepository.restoreDeleted('integration-user-b', content.id),
    ).rejects.toThrow(NotFoundException);

    const restoredContent = await contentRepository.restoreDeleted(
      'integration-user-a',
      content.id,
    );
    expect(restoredContent.deletedAt).toBeNull();
    await expect(
      contentRepository.findById('integration-user-a', content.id),
    ).resolves.toMatchObject({ id: content.id, title: 'Recoverable note' });

    const folder = await folderRepository.create(
      'integration-user-a',
      'integration-folder-trash',
      { name: 'Recoverable folder' },
    );
    await folderRepository.remove('integration-user-a', folder.id);

    await expect(
      folderRepository.findById('integration-user-a', folder.id),
    ).rejects.toThrow(NotFoundException);

    const deletedFolders = await folderRepository.findTrash(
      'integration-user-a',
      0,
      10,
    );
    expect(deletedFolders.map((item) => item.id)).toContain(folder.id);
    expect(await folderRepository.countTrash('integration-user-a')).toBe(1);

    await expect(
      folderRepository.restoreDeleted('integration-user-b', folder.id),
    ).rejects.toThrow(NotFoundException);

    const restoredFolder = await folderRepository.restoreDeleted(
      'integration-user-a',
      folder.id,
    );
    expect(restoredFolder.deletedAt).toBeNull();
    await expect(
      folderRepository.findById('integration-user-a', folder.id),
    ).resolves.toMatchObject({ id: folder.id, name: 'Recoverable folder' });

    const [contentEvents, folderEvents] = await Promise.all([
      prisma.searchOutboxEvent.findMany({
        where: { entityId: content.id },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.searchOutboxEvent.findMany({
        where: { entityId: folder.id },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    expect(contentEvents.map((event) => event.operation)).toEqual([
      SearchOutboxOperation.UPSERT,
      SearchOutboxOperation.DELETE,
      SearchOutboxOperation.UPSERT,
    ]);
    expect(folderEvents.map((event) => event.operation)).toEqual([
      SearchOutboxOperation.UPSERT,
      SearchOutboxOperation.DELETE,
      SearchOutboxOperation.UPSERT,
    ]);
  });

  it('commits a document processing event atomically with uploaded attachment metadata', async () => {
    const content = await contentRepository.create(
      'integration-content-ingestion',
      'integration-user-a',
      {
        title: 'Ingestion source',
        type: ContentType.PDF,
        visibility: Visibility.PRIVATE,
      },
    );

    const attachment = await attachmentRepository.createUploaded(
      'integration-user-a',
      'integration-attachment-ingestion',
      {
        contentId: content.id,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        originalFileName: 'source.pdf',
        extension: 'pdf',
        path: 'attachments/integration-user-a/source.pdf',
        mimeType: 'application/pdf',
        size: 128,
      },
    );

    const event = await prisma.documentProcessingOutboxEvent.findFirstOrThrow({
      where: { attachmentId: attachment.id },
    });

    expect(event).toMatchObject({
      attachmentId: attachment.id,
      userId: 'integration-user-a',
      status: DocumentProcessingOutboxStatus.PENDING,
      attempts: 0,
    });
  });

  it('expires quarantined bytes without removing recent quarantines or losing the audit state', async () => {
    const user = 'integration-user-a';
    const now = new Date();
    const document = await contentRepository.create(
      'quarantine-retention',
      user,
      {
        title: 'Quarantine retention',
        type: ContentType.PDF,
        visibility: Visibility.PRIVATE,
      },
    );
    const expired = 'quarantine-expired';
    const recent = 'quarantine-recent';
    const objectPath = (id: string) =>
      `attachments/${user}/${document.id}/${id}.pdf`;
    for (const id of [expired, recent]) {
      await attachmentRepository.createUploaded(user, id, {
        contentId: document.id,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        path: objectPath(id),
        extension: 'pdf',
        originalFileName: 'document.pdf',
        mimeType: 'application/pdf',
        size: 100,
      });
      await prisma.attachment.update({
        where: { id },
        data: {
          scanState: 'QUARANTINED',
          quarantinedAt:
            id === recent ? now : new Date(now.getTime() - 31 * 86_400_000),
          processingStatus: 'FAILED',
        },
      });
    }
    const deleteObject = jest.fn().mockResolvedValue(undefined);
    const worker = new ManagedObjectDeletionWorker(
      prisma,
      { delete: deleteObject } as unknown as CloudflareR2Service,
      logger,
    );
    await expect(worker.scheduleExpiredQuarantine(now)).resolves.toBe(true);
    await expect(worker.scheduleExpiredQuarantine(now)).resolves.toBe(false);
    expect(deleteObject).not.toHaveBeenCalled();
    const queued = await prisma.managedObjectDeletion.findUnique({
      where: { key: objectPath(expired) },
    });
    expect(queued?.reservedBytes).toBe(100);
    await expect(worker.processNext()).resolves.toBe(true);
    expect(deleteObject).toHaveBeenCalledWith(
      objectPath(expired),
      expect.any(AbortSignal),
    );
    expect(
      await prisma.attachment.findUnique({ where: { id: expired } }),
    ).toMatchObject({
      scanState: 'QUARANTINED',
      quarantineCleanupAt: now,
    });
    expect(
      await prisma.attachment.findUnique({ where: { id: recent } }),
    ).toMatchObject({
      scanState: 'QUARANTINED',
      quarantineCleanupAt: null,
    });
  });

  it('restricts object deletion to the workspace and retries storage outages durably', async () => {
    const owner = 'integration-user-a';
    const id = 'pending-object-deletion';
    const content = await contentRepository.create('deletion-source', owner, {
      title: 'Deletion source',
      type: ContentType.PDF,
      visibility: Visibility.PRIVATE,
    });
    const key = `attachments/${owner}/${content.id}/${id}.pdf`;
    await attachmentRepository.createUploaded(owner, id, {
      contentId: content.id,
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      originalFileName: 'source.pdf',
      extension: 'pdf',
      path: key,
      mimeType: 'application/pdf',
      size: 128,
    });

    await expect(
      attachmentRepository.delete('integration-user-b', id),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.managedObjectDeletion.count()).toBe(0);

    await attachmentRepository.delete(owner, id);
    expect(await prisma.attachment.count({ where: { id } })).toBe(0);
    expect(
      await prisma.searchOutboxEvent.count({
        where: { entityId: id, operation: SearchOutboxOperation.DELETE },
      }),
    ).toBe(1);
    expect(await prisma.managedObjectDeletion.count({ where: { key } })).toBe(
      1,
    );

    const deleteObject = jest
      .fn()
      .mockRejectedValueOnce(new Error('R2 unavailable'));
    const storage = { delete: deleteObject } as unknown as CloudflareR2Service;
    const first = new ManagedObjectDeletionWorker(prisma, storage, logger);
    const second = new ManagedObjectDeletionWorker(prisma, storage, logger);
    expect(
      await Promise.all([first.processNext(), second.processNext()]),
    ).toEqual(expect.arrayContaining([true, false]));
    expect(deleteObject).toHaveBeenCalledTimes(1);
    const retry = await prisma.managedObjectDeletion.findUniqueOrThrow({
      where: { key },
    });
    expect(retry.attempts).toBe(1);
    expect(retry.availableAt.getTime()).toBeGreaterThan(Date.now());
    await prisma.managedObjectDeletion.update({
      where: { key },
      data: { availableAt: new Date(0) },
    });
    await expect(second.processNext()).resolves.toBe(true);
    expect(deleteObject).toHaveBeenCalledWith(key, expect.any(AbortSignal));
    expect(await prisma.managedObjectDeletion.count({ where: { key } })).toBe(
      0,
    );
  });

  it('claims document processing events safely across concurrent dispatchers', async () => {
    const content = await contentRepository.create(
      'integration-content-dispatch',
      'integration-user-a',
      {
        title: 'Dispatcher source',
        type: ContentType.PDF,
        visibility: Visibility.PRIVATE,
      },
    );

    await Promise.all(
      [
        'integration-attachment-dispatch-a',
        'integration-attachment-dispatch-b',
      ].map((id) =>
        attachmentRepository.createUploaded('integration-user-a', id, {
          contentId: content.id,
          storageProvider: StorageProvider.CLOUDFLARE_R2,
          originalFileName: `${id}.pdf`,
          extension: 'pdf',
          path: `attachments/${id}.pdf`,
          mimeType: 'application/pdf',
          size: 128,
        }),
      ),
    );

    const dispatcherA = new DocumentProcessingOutboxDispatcher(
      prisma,
      { add: jest.fn() } as never,
      logger,
    );
    const dispatcherB = new DocumentProcessingOutboxDispatcher(
      prisma,
      { add: jest.fn() } as never,
      logger,
    );
    const claim = (
      dispatcher: DocumentProcessingOutboxDispatcher,
    ): Promise<Array<{ id: string }>> =>
      (
        dispatcher as unknown as {
          claimBatch(): Promise<Array<{ id: string }>>;
        }
      ).claimBatch();

    const [claimedA, claimedB] = await Promise.all([
      claim(dispatcherA),
      claim(dispatcherB),
    ]);
    const allIds = [...claimedA, ...claimedB].map((event) => event.id);

    expect(new Set(allIds).size).toBe(2);
    expect(
      await prisma.documentProcessingOutboxEvent.count({
        where: {
          id: { in: allIds },
          status: DocumentProcessingOutboxStatus.PROCESSING,
          attempts: 1,
        },
      }),
    ).toBe(2);
  });

  it('reauthenticates erasure, preserves shared attribution, and purges private workspace data', async () => {
    const owner = 'integration-user-a';
    const recipient = 'integration-user-b';
    const passwords = new PasswordService();
    const password = 'account erasure test password';
    await prisma.user.update({
      where: { id: owner },
      data: {
        passwordHash: await passwords.hash(password),
        bio: 'Private bio',
      },
    });
    const repository = new AuthRepository(prisma);
    const auth = new AuthService(
      repository,
      passwords,
      new TokenService(new JwtService(), new ConfigService()),
      new IdService(),
    );
    const erasure = new AccountErasureService(prisma, auth);
    const organizations = new OrganizationService(prisma);
    const team = await organizations.create(owner, { name: 'Retained team' });
    await expect(erasure.request(owner, 'wrong password')).rejects.toThrow(
      'incorrect',
    );
    await expect(erasure.request(owner, password)).rejects.toThrow(
      'sole owner',
    );
    expect(await prisma.accountErasure.count()).toBe(0);
    const member = await prisma.organizationMember.create({
      data: {
        id: 'erasure-owner-successor',
        organizationId: team.id,
        userId: recipient,
      },
    });
    await organizations.transferOwnership(owner, team.id, member.id);

    const shared = await workspaceContext.run(
      { id: team.workspaces[0].id, organizationId: team.id, userId: owner },
      () =>
        contentRepository.create('shared-erasure-source', owner, {
          title: 'Shared source',
          type: ContentType.NOTE,
          visibility: Visibility.PRIVATE,
        }),
    );
    const folder = await folderRepository.create(
      owner,
      'personal-erasure-folder',
      {
        name: 'Personal folder',
      },
    );
    const personal = await contentRepository.create(
      'personal-erasure-source',
      owner,
      {
        title: 'Personal source',
        type: ContentType.PDF,
        visibility: Visibility.PRIVATE,
        folderId: folder.id,
      },
    );
    const id = 'erasure-attachment';
    const path = `attachments/${owner}/${personal.id}/${id}.pdf`;
    await attachmentRepository.createUploaded(owner, id, {
      contentId: personal.id,
      path,
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      originalFileName: 'source.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      size: 128,
    });
    const session = await prisma.authSession.create({
      data: {
        id: 'erasure-session',
        userId: owner,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.attachment.update({
      where: { id },
      data: { scanState: 'CLEAN', scanDigest: 'b'.repeat(64) },
    });
    await attachmentRepository.delete(owner, id);
    expect(
      await prisma.managedObjectDeletion.count({ where: { key: path } }),
    ).toBe(0);
    const archiveKey = 'personal-archives/account-erasure-fixture.tar.gz';
    const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);
    await prisma.personalArchive.create({
      data: {
        id: 'erasure-archive',
        userId: owner,
        objectKey: archiveKey,
        expiresAt,
      },
    });
    await prisma.managedObjectDeletion.create({
      data: { key: archiveKey, availableAt: expiresAt },
    });
    expect(await repository.isActiveSession(owner, session.id)).toBe(true);
    await erasure.request(owner, password);
    expect(await repository.isActiveSession(owner, session.id)).toBe(false);
    expect(
      await prisma.personalArchive.findFirst({ where: { userId: owner } }),
    ).toBeNull();
    const archiveDeletion =
      await prisma.managedObjectDeletion.findUniqueOrThrow({
        where: { key: archiveKey },
      });
    expect(archiveDeletion.availableAt.getTime()).toBeLessThanOrEqual(
      Date.now(),
    );
    await expect(
      organizations.create(owner, { name: 'Unavailable' }),
    ).rejects.toThrow('unavailable');
    const anonymized = await prisma.user.findUniqueOrThrow({
      where: { id: owner },
    });
    expect(anonymized).toMatchObject({
      displayName: 'Deleted account',
      bio: null,
      passwordHash: '',
    });
    expect(anonymized.email).toMatch(/@deleted\.invalid$/);

    const worker = new AccountErasureWorker(prisma, logger);
    for (let batch = 0; batch < 4; batch++) {
      await expect(worker.processNext()).resolves.toBe(true);
    }
    await expect(worker.processNext()).resolves.toBe(false);
    expect(
      await prisma.workspace.count({ where: { ownerUserId: owner } }),
    ).toBe(0);
    expect(
      await prisma.managedObjectDeletion.count({ where: { key: path } }),
    ).toBe(1);
    const deletes = await prisma.searchOutboxEvent.findMany({
      where: { operation: SearchOutboxOperation.DELETE },
      select: { entityId: true },
    });
    expect(deletes.map(({ entityId }) => entityId).sort()).toEqual(
      [id, personal.id, folder.id].sort(),
    );
    expect(
      await prisma.content.findUniqueOrThrow({ where: { id: shared.id } }),
    ).toMatchObject({
      title: 'Shared source',
      userId: owner,
    });
    expect(
      await prisma.organizationMember.findMany({
        where: { organizationId: team.id },
      }),
    ).toEqual([expect.objectContaining({ userId: recipient, role: 'OWNER' })]);
  });

  it('revokes a deleted organization immediately and purges only its workspaces in durable batches', async () => {
    const owner = 'integration-user-a';
    const member = 'integration-user-b';
    const passwords = new PasswordService();
    const password = 'tenant erasure fixture password';
    const passwordHash = await passwords.hash(password);
    await prisma.user.updateMany({ data: { passwordHash } });
    const auth = new AuthService(
      new AuthRepository(prisma),
      passwords,
      new TokenService(new JwtService(), new ConfigService()),
      new IdService(),
    );
    const organizations = new OrganizationService(prisma);
    const erasure = new OrganizationErasureService(prisma, auth);
    const organization = await organizations.create(owner, {
      name: 'Organization to delete',
    });
    const other = await organizations.create(owner, {
      name: 'Retained organization',
    });
    const workspace = organization.workspaces[0];
    await prisma.organizationMember.create({
      data: {
        id: 'erasure-member',
        organizationId: organization.id,
        userId: member,
      },
    });

    const personal = await contentRepository.create(
      'org-erasure-personal',
      owner,
      {
        title: 'Retained private note',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      },
    );
    const shared = await workspaceContext.run(
      {
        id: workspace.id,
        organizationId: organization.id,
        userId: owner,
      },
      async () => {
        const folder = await folderRepository.create(
          owner,
          'org-erasure-folder',
          { name: 'Shared folder' },
        );
        const content = await contentRepository.create(
          'org-erasure-note',
          owner,
          {
            title: 'Shared note',
            type: ContentType.NOTE,
            visibility: Visibility.PRIVATE,
            folderId: folder.id,
          },
        );
        const path = `attachments/${owner}/${content.id}/org-erasure-file.txt`;
        await attachmentRepository.createUploaded(owner, 'org-erasure-file', {
          contentId: content.id,
          originalFileName: 'source.txt',
          extension: 'txt',
          mimeType: 'text/plain',
          size: 10,
          path,
          storageProvider: StorageProvider.CLOUDFLARE_R2,
        });
        return { content, path, folder };
      },
    );

    await expect(
      erasure.request(member, organization.id, organization.name, password),
    ).rejects.toThrow('Only an owner');
    await expect(
      organizations.rename(
        member,
        organization.id,
        'Forbidden rename',
        workspace.id,
      ),
    ).rejects.toThrow('Only owners and administrators');
    await prisma.organizationMember.update({
      where: { id: 'erasure-member' },
      data: { role: 'ADMIN' },
    });
    await expect(
      organizations.rename(
        member,
        organization.id,
        'Foreign workspace',
        other.workspaces[0].id,
        { makeDefault: true },
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(
      organizations.rename(
        member,
        organization.id,
        'Renamed workspace',
        workspace.id,
      ),
    ).resolves.toEqual({ id: workspace.id, name: 'Renamed workspace' });
    const second = await organizations.createWorkspace(
      member,
      organization.id,
      {
        name: 'Second workspace',
      },
    );
    await organizations.rename(
      member,
      organization.id,
      'Second workspace',
      second.id,
      {
        description: '  Shared handover  ',
        makeDefault: true,
      },
    );
    await organizations.rename(
      member,
      organization.id,
      organization.name,
      undefined,
      {
        description: 'Team release workspace',
      },
    );
    expect(await organizations.listWorkspaces(member, organization.id)).toEqual(
      [
        expect.objectContaining({
          id: second.id,
          isDefault: true,
          description: 'Shared handover',
        }),
        expect.objectContaining({ id: workspace.id, isDefault: false }),
      ],
    );
    expect(
      await prisma.organization.findUnique({ where: { id: organization.id } }),
    ).toMatchObject({ description: 'Team release workspace' });
    expect(
      (await organizations.listAudit(member, organization.id)).events,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'WORKSPACE_RENAMED' }),
      ]),
    );
    await expect(
      erasure.request(member, other.id, other.name, password),
    ).rejects.toThrow(NotFoundException);
    await expect(
      erasure.request(owner, organization.id, 'incorrect name', password),
    ).rejects.toThrow('exact organization name');
    await expect(
      erasure.request(owner, organization.id, organization.name, 'wrong'),
    ).rejects.toThrow('incorrect');
    await expect(
      erasure.request(owner, organization.id, organization.name, password),
    ).resolves.toEqual({ accepted: true });
    expect(await organizations.list(owner)).toEqual([
      expect.objectContaining({ id: other.id }),
    ]);
    expect(await organizations.list(member)).toEqual([]);
    await expect(
      organizations.listWorkspaces(member, organization.id),
    ).rejects.toThrow(NotFoundException);
    expect(
      await prisma.workspace.findUnique({ where: { id: workspace.id } }),
    ).not.toBeNull();

    const worker = new AccountErasureWorker(prisma, logger);
    for (let batch = 0; batch < 4; batch++) {
      await expect(worker.processNext()).resolves.toBe(true);
    }
    await expect(worker.processNext()).resolves.toBe(false);
    expect(
      await prisma.organization.findUnique({ where: { id: organization.id } }),
    ).toBeNull();
    expect(
      await prisma.organization.findUnique({ where: { id: other.id } }),
    ).not.toBeNull();
    expect(
      await prisma.content.findUnique({ where: { id: personal.id } }),
    ).not.toBeNull();
    expect(
      await prisma.auditLog.count({
        where: {
          organizationId: organization.id,
          action: 'ORGANIZATION_DELETION_REQUESTED',
        },
      }),
    ).toBe(1);
    expect(
      await prisma.managedObjectDeletion.count({ where: { key: shared.path } }),
    ).toBe(1);
    expect(
      await prisma.searchOutboxEvent.count({
        where: {
          operation: 'DELETE',
          entityId: {
            in: [shared.content.id, shared.folder.id, 'org-erasure-file'],
          },
        },
      }),
    ).toBe(3);
  }, 30_000);

  it('builds private and team archives, queues imported originals for scanning and revokes admin downloads', async () => {
    const owner = 'integration-user-a';
    const other = 'integration-user-b';
    const files = Buffer.from('approved sample');
    const digest = createHash('sha256').update(files).digest('hex');
    const content = await contentRepository.create('archive-content', owner, {
      title: 'Personal archive source',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    });
    await contentRepository.create('archive-outside-content', other, {
      title: 'Foreign archive source',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
    });
    await prisma.tag.createMany({
      data: Array.from({ length: 5001 }, (_, i) => ({
        id: `archive-tag-${i}`,
        name: `Tag ${i}`,
        userId: owner,
        workspaceId: 'integration-workspace-a',
      })),
    });
    for (const id of [
      'archive-approved',
      'archive-pending',
      'archive-replaced',
      'archive-history',
    ]) {
      const path = `attachments/${owner}/${content.id}/${id}.txt`;
      await attachmentRepository.createUploaded(owner, id, {
        contentId: content.id,
        originalFileName: `${id}.txt`,
        extension: 'txt',
        mimeType: 'text/plain',
        size: files.length,
        path,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
      });
      if (id !== 'archive-pending') {
        await prisma.attachment.update({
          where: { id },
          data: { scanState: 'CLEAN', scanDigest: digest },
        });
      }
    }
    await attachmentRepository.delete(owner, 'archive-history');

    const storage = {
      downloadStream: jest.fn((key: string) =>
        Promise.resolve({
          body: Readable.from([
            key.endsWith('archive-approved.txt') ||
            key.endsWith('archive-team-approved.txt') ||
            key.endsWith('archive-history.txt')
              ? files
              : Buffer.alloc(files.length),
          ]),
          length: files.length,
        }),
      ),
      uploadStream: jest.fn(async (_key: string, input: Readable) => {
        const chunks: Buffer[] = [];
        for await (const chunk of input as AsyncIterable<Buffer>)
          chunks.push(chunk);
        compressed = Buffer.concat(chunks);
        uploaded = gunzipSync(compressed);
      }),
      upload: jest.fn().mockResolvedValue(undefined),
    };
    let compressed: Buffer = Buffer.alloc(0);
    let uploaded: Buffer = Buffer.alloc(0);
    const objectStore = storage as unknown as CloudflareR2Service;
    const archives = new PersonalArchiveService(prisma);
    const worker = new PersonalArchiveWorker(
      prisma,
      objectStore,
      new PersonalArchiveBuilder(prisma, objectStore),
      logger,
    );
    await expect(
      new PersonalExportService(prisma).export(owner),
    ).rejects.toThrow('interactive export limit');
    await expect(archives.request(owner)).resolves.toEqual({
      status: 'QUEUED',
    });
    await expect(archives.request(owner)).resolves.toEqual({
      status: 'QUEUED',
    });
    await expect(worker.processNext()).resolves.toBe(true);
    await expect(archives.status(owner)).resolves.toMatchObject({
      status: 'READY',
    });
    await expect(archives.issueTicket(other, 'absent')).rejects.toThrow(
      NotFoundException,
    );
    expect(storage.downloadStream).toHaveBeenCalledTimes(3);
    expect(storage.uploadStream).toHaveBeenCalledTimes(1);

    const entries = new Map<string, Buffer>();
    for (let offset = 0; uploaded[offset];) {
      const header = uploaded.subarray(offset, offset + 512);
      const path = header.subarray(0, 100).toString('ascii').split('\0')[0];
      const size = Number.parseInt(
        header.subarray(124, 135).toString('ascii'),
        8,
      );
      entries.set(path, uploaded.subarray(offset + 512, offset + 512 + size));
      offset += 512 + 512 * Math.ceil(size / 512);
    }
    const json = entries.get('workspace.json')?.toString() ?? '';
    const parsed = JSON.parse(json) as { tags: unknown[] };
    expect(parsed.tags).toHaveLength(5001);
    expect(json).toContain('Personal archive source');
    expect(json).not.toContain('Foreign archive source');
    expect(json).not.toContain('passwordHash');
    const manifest = entries.get('attachments.jsonl')?.toString() ?? '';
    const archivePath =
      'files/' + createHash('sha256').update('archive-approved').digest('hex');
    expect(entries.get(archivePath)).toEqual(files);
    expect(manifest).toContain('"id":"archive-pending","archivePath":null');
    expect(manifest).toContain('"id":"archive-replaced","archivePath":null');
    const retainedPath =
      'files/' + createHash('sha256').update('archive-history').digest('hex');
    expect(entries.get(retainedPath)).toEqual(files);
    expect(manifest).toContain('"versionOnly":true');
    expect(entries.size).toBe(4);

    const session = await prisma.authSession.create({
      data: {
        id: 'archive-session',
        userId: owner,
        expiresAt: new Date(Date.now() + 120_000),
      },
    });
    const { ticket } = await archives.issueTicket(owner, session.id);
    const results = await Promise.allSettled([
      archives.consumeTicket(ticket),
      archives.consumeTicket(ticket),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const { ticket: revoked } = await archives.issueTicket(owner, session.id);
    await prisma.authSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    await expect(archives.consumeTicket(revoked)).rejects.toThrow(
      NotFoundException,
    );
    const archive = await prisma.personalArchive.findFirstOrThrow({
      where: { userId: owner, organizationId: null },
    });
    expect(
      await prisma.managedObjectDeletion.findUnique({
        where: { key: archive.objectKey! },
      }),
    ).toMatchObject({
      availableAt: archive.expiresAt,
    });

    const organizations = new OrganizationService(prisma);
    const organization = await organizations.create(owner, {
      name: 'Team archive',
    });
    const team = organization.workspaces[0];
    await prisma.organizationMember.create({
      data: {
        id: 'archive-admin',
        organizationId: organization.id,
        userId: other,
        role: 'ADMIN',
      },
    });
    await prisma.content.create({
      data: {
        id: 'archive-team-note',
        userId: other,
        workspaceId: team.id,
        type: ContentType.NOTE,
        title: 'Team archive source',
      },
    });
    await prisma.assistantMemoryPreference.create({
      data: { userId: other, workspaceId: team.id, enabled: true },
    });
    await prisma.attachment.create({
      data: {
        id: 'archive-team-approved',
        contentId: 'archive-team-note',
        originalFileName: 'team.doc.txt',
        mimeType: 'text/plain',
        extension: 'txt',
        path: `attachments/${other}/archive-team-note/archive-team-approved.txt`,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        size: files.length,
        scanState: 'CLEAN',
        scanDigest: digest,
      },
    });
    const adminSession = await prisma.authSession.create({
      data: {
        id: 'archive-admin-session',
        userId: other,
        expiresAt: new Date(Date.now() + 120_000),
      },
    });
    await expect(archives.request(other, 'foreign-org')).rejects.toThrow(
      NotFoundException,
    );
    await expect(archives.request(other, organization.id)).resolves.toEqual({
      status: 'QUEUED',
    });
    await expect(worker.processNext()).resolves.toBe(true);
    await expect(
      archives.status(other, organization.id),
    ).resolves.toMatchObject({ status: 'READY' });
    const exported = uploaded.toString();
    expect(exported).toContain('organization.json');
    expect(exported).toContain('Team archive source');
    expect(exported).toContain('team.doc.txt');
    expect(exported).toContain(files.toString());
    expect(exported).not.toContain('Personal archive source');
    expect(exported).not.toContain('Foreign archive source');
    expect(exported).toContain('"assistantMemoryPreferences":[]');
    const archiveImport = new LibraryArchiveImportService(
      new LibraryTransferService(prisma),
      new AttachmentService(
        attachmentRepository,
        new IdService(),
        objectStore,
        logger,
      ),
    );
    const restored = await archiveImport.import(other, compressed);
    expect(restored).toMatchObject({
      imported: 1,
      attachmentsQueued: 1,
      failed: [],
    });
    const importedAttachment = await prisma.attachment.findFirstOrThrow({
      where: {
        originalFileName: 'team.doc.txt',
        id: { not: 'archive-team-approved' },
      },
      include: { content: { include: { workspace: true } } },
    });
    expect(importedAttachment).toMatchObject({
      scanState: 'PENDING',
      content: {
        userId: other,
        workspace: { organizationId: null, ownerUserId: other },
      },
    });
    expect(storage.upload).toHaveBeenLastCalledWith(
      importedAttachment.path,
      files,
      'text/plain',
      expect.any(AbortSignal),
    );
    expect(
      await prisma.documentProcessingOutboxEvent.count({
        where: { attachmentId: importedAttachment.id },
      }),
    ).toBe(1);
    const organizationTicket = await archives.issueTicket(
      other,
      adminSession.id,
      organization.id,
    );
    const organizationArchive = await prisma.personalArchive.findFirstOrThrow({
      where: { userId: other, organizationId: organization.id },
    });
    await organizations.updateMemberRole(
      owner,
      organization.id,
      'archive-admin',
      'MEMBER',
    );
    await expect(archives.status(other, organization.id)).rejects.toThrow(
      'Only owners and administrators',
    );
    await expect(
      archives.consumeTicket(organizationTicket.ticket),
    ).rejects.toThrow(NotFoundException);
    const cleanup = await prisma.managedObjectDeletion.findUniqueOrThrow({
      where: { key: organizationArchive.objectKey! },
    });
    expect(cleanup.availableAt.getTime()).toBeLessThanOrEqual(Date.now());
  }, 30_000);

  it('consumes a live upload reservation and retains cleanup when finalization is rejected', async () => {
    const owner = 'integration-user-a';
    const content = await contentRepository.create(
      'reservation-source',
      owner,
      {
        title: 'Reservation source',
        type: ContentType.PDF,
        visibility: Visibility.PRIVATE,
      },
    );
    const upload = async (id: string) => {
      const path = `attachments/${owner}/${content.id}/${id}.pdf`;
      await attachmentRepository.reserveUploadCleanup(path);
      return {
        path,
        finalize: () =>
          attachmentRepository.createUploaded(owner, id, {
            contentId: content.id,
            storageProvider: StorageProvider.CLOUDFLARE_R2,
            originalFileName: 'source.pdf',
            extension: 'pdf',
            path,
            mimeType: 'application/pdf',
            size: 128,
            cleanupReserved: true,
          }),
      };
    };

    const accepted = await upload('accepted-upload');
    await expect(accepted.finalize()).resolves.toMatchObject({
      path: accepted.path,
    });
    expect(
      await prisma.managedObjectDeletion.count({
        where: { key: accepted.path },
      }),
    ).toBe(0);

    const expired = await upload('expired-upload');
    await prisma.managedObjectDeletion.update({
      where: { key: expired.path },
      data: { availableAt: new Date(0) },
    });
    await expect(expired.finalize()).rejects.toThrow('The upload expired');
    const disabled = await upload('disabled-upload');
    await prisma.user.update({
      where: { id: owner },
      data: { deletedAt: new Date() },
    });
    await expect(disabled.finalize()).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.managedObjectDeletion.count()).toBe(2);
    expect(
      await prisma.attachment.count({
        where: { path: { in: [expired.path, disabled.path] } },
      }),
    ).toBe(0);
  });

  it('reclaims expired document processing leases', async () => {
    const content = await contentRepository.create(
      'integration-content-lease',
      'integration-user-a',
      {
        title: 'Lease source',
        type: ContentType.PDF,
        visibility: Visibility.PRIVATE,
      },
    );
    const attachment = await attachmentRepository.createUploaded(
      'integration-user-a',
      'integration-attachment-lease',
      {
        contentId: content.id,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        originalFileName: 'lease.pdf',
        extension: 'pdf',
        path: 'attachments/lease.pdf',
        mimeType: 'application/pdf',
        size: 128,
      },
    );
    const event = await prisma.documentProcessingOutboxEvent.findFirstOrThrow({
      where: { attachmentId: attachment.id },
    });
    await prisma.documentProcessingOutboxEvent.update({
      where: { id: event.id },
      data: {
        status: DocumentProcessingOutboxStatus.PROCESSING,
        attempts: 1,
        lockedAt: new Date(Date.now() - 10 * 60 * 1_000),
      },
    });

    const dispatcher = new DocumentProcessingOutboxDispatcher(
      prisma,
      { add: jest.fn() } as never,
      logger,
    );
    const claimed = await (
      dispatcher as unknown as {
        claimBatch(): Promise<Array<{ id: string; attempts: number }>>;
      }
    ).claimBatch();

    expect(claimed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: event.id, attempts: 2 }),
      ]),
    );
  });

  it('prevents one user from reading another user content', async () => {
    await prisma.content.create({
      data: {
        id: 'integration-content-a',
        userId: 'integration-user-a',
        workspaceId: 'integration-workspace-a',
        title: 'Private content',
      },
    });

    await expect(
      contentRepository.findById('integration-user-b', 'integration-content-a'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('prevents one user from moving another user content', async () => {
    await prisma.folder.create({
      data: {
        id: 'integration-folder-b',
        userId: 'integration-user-b',
        workspaceId: 'integration-workspace-b',
        name: 'B folder',
      },
    });
    await prisma.content.create({
      data: {
        id: 'integration-content-a',
        userId: 'integration-user-a',
        workspaceId: 'integration-workspace-a',
        title: 'Private content',
      },
    });

    await expect(
      contentRepository.move(
        'integration-user-b',
        'integration-content-a',
        'integration-folder-b',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    const unchanged = await prisma.content.findUniqueOrThrow({
      where: { id: 'integration-content-a' },
    });
    expect(unchanged.userId).toBe('integration-user-a');
    expect(unchanged.folderId).toBeNull();
  });

  it('prevents creating content in another user folder', async () => {
    await prisma.folder.create({
      data: {
        id: 'integration-folder-a',
        userId: 'integration-user-a',
        workspaceId: 'integration-workspace-a',
        name: 'A folder',
      },
    });

    await expect(
      contentRepository.create('integration-content-b', 'integration-user-b', {
        title: 'Cross-tenant content',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
        folderId: 'integration-folder-a',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      prisma.content.findUnique({
        where: { id: 'integration-content-b' },
      }),
    ).resolves.toBeNull();
  });

  it('prevents creating a folder under another user folder', async () => {
    await prisma.folder.create({
      data: {
        id: 'integration-folder-a',
        userId: 'integration-user-a',
        workspaceId: 'integration-workspace-a',
        name: 'A folder',
      },
    });

    await expect(
      folderRepository.create('integration-user-b', 'integration-folder-b', {
        name: 'Child folder',
        parentFolderId: 'integration-folder-a',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      prisma.folder.findUnique({
        where: { id: 'integration-folder-b' },
      }),
    ).resolves.toBeNull();
  });

  it('persists content mutations and their search events atomically', async () => {
    const content = await contentRepository.create(
      'integration-content-outbox',
      'integration-user-a',
      {
        title: 'Outbox note',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      },
    );

    const createdEvent = await prisma.searchOutboxEvent.findFirstOrThrow({
      where: {
        entityType: SearchOutboxEntityType.CONTENT,
        entityId: content.id,
      },
    });
    expect(createdEvent.operation).toBe(SearchOutboxOperation.UPSERT);
    expect(createdEvent.status).toBe(SearchOutboxStatus.PENDING);

    await contentRepository.update('integration-user-a', content.id, {
      title: 'Updated outbox note',
    });
    await contentRepository.remove('integration-user-a', content.id);

    const events = await prisma.searchOutboxEvent.findMany({
      where: { entityId: content.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(events).toHaveLength(3);
    expect(events.map((event) => event.operation)).toEqual([
      SearchOutboxOperation.UPSERT,
      SearchOutboxOperation.UPSERT,
      SearchOutboxOperation.DELETE,
    ]);
  });

  it('persists folder and attachment search intents with their mutations', async () => {
    const folder = await folderRepository.create(
      'integration-user-a',
      'integration-folder-outbox',
      { name: 'Outbox folder' },
    );
    const folderEvent = await prisma.searchOutboxEvent.findFirstOrThrow({
      where: {
        entityType: SearchOutboxEntityType.FOLDER,
        entityId: folder.id,
      },
    });
    expect(folderEvent.operation).toBe(SearchOutboxOperation.UPSERT);

    const content = await prisma.content.create({
      data: {
        id: 'integration-content-for-attachment',
        userId: 'integration-user-a',
        workspaceId: 'integration-workspace-a',
        title: 'Attachment parent',
      },
    });
    const attachment = await attachmentRepository.create(
      'integration-user-a',
      'integration-attachment-outbox',
      {
        contentId: content.id,
        storageProvider: StorageProvider.LOCAL,
        originalFileName: 'reference.txt',
        extension: 'txt',
        path: 'integration/reference.txt',
        mimeType: 'text/plain',
        size: 10,
      },
    );
    const attachmentEvent = await prisma.searchOutboxEvent.findFirstOrThrow({
      where: {
        entityType: SearchOutboxEntityType.ATTACHMENT,
        entityId: attachment.id,
      },
    });
    expect(attachmentEvent.operation).toBe(SearchOutboxOperation.UPSERT);
  });

  it('claims independent outbox aggregates across workers without duplicate claims', async () => {
    await prisma.searchOutboxEvent.createMany({
      data: Array.from({ length: 50 }, (_, index) => ({
        id: `integration-outbox-${index}`,
        entityType: SearchOutboxEntityType.CONTENT,
        entityId: `integration-content-${index}`,
        userId: 'integration-user-a',
        operation: SearchOutboxOperation.UPSERT,
      })),
    });

    const [firstWorkerBatch, secondWorkerBatch] = await Promise.all([
      searchOutboxWorker['claimBatch'](),
      searchOutboxWorker['claimBatch'](),
    ]);

    const claimedIds = [
      ...firstWorkerBatch.map((event) => event.id),
      ...secondWorkerBatch.map((event) => event.id),
    ];

    expect(claimedIds).toHaveLength(50);
    expect(new Set(claimedIds).size).toBe(50);
    expect(firstWorkerBatch.length).toBeLessThanOrEqual(25);
    expect(secondWorkerBatch.length).toBeLessThanOrEqual(25);
  });

  it('serializes pending events for the same aggregate', async () => {
    const olderEventAt = new Date(Date.now() - 2_000);
    const newerEventAt = new Date(Date.now() - 1_000);

    await prisma.searchOutboxEvent.createMany({
      data: [
        {
          id: 'integration-outbox-older',
          entityType: SearchOutboxEntityType.CONTENT,
          entityId: 'integration-content-ordered',
          userId: 'integration-user-a',
          operation: SearchOutboxOperation.UPSERT,
          createdAt: olderEventAt,
        },
        {
          id: 'integration-outbox-newer',
          entityType: SearchOutboxEntityType.CONTENT,
          entityId: 'integration-content-ordered',
          userId: 'integration-user-a',
          operation: SearchOutboxOperation.DELETE,
          createdAt: newerEventAt,
        },
      ],
    });

    const firstBatch = await searchOutboxWorker['claimBatch']();
    expect(firstBatch.map((event) => event.id)).toContain(
      'integration-outbox-older',
    );
    expect(firstBatch.map((event) => event.id)).not.toContain(
      'integration-outbox-newer',
    );

    await expect(searchOutboxWorker['claimBatch']()).resolves.toHaveLength(0);

    await prisma.searchOutboxEvent.update({
      where: { id: 'integration-outbox-older' },
      data: { status: SearchOutboxStatus.PROCESSED, lockedAt: null },
    });

    const secondBatch = await searchOutboxWorker['claimBatch']();
    expect(secondBatch.map((event) => event.id)).toContain(
      'integration-outbox-newer',
    );
  });

  it('reclaims processing events after their lease expires', async () => {
    await prisma.searchOutboxEvent.create({
      data: {
        id: 'integration-outbox-expired-lease',
        entityType: SearchOutboxEntityType.CONTENT,
        entityId: 'integration-content-expired-lease',
        userId: 'integration-user-a',
        operation: SearchOutboxOperation.UPSERT,
        status: SearchOutboxStatus.PROCESSING,
        attempts: 3,
        lockedAt: new Date(Date.now() - 10 * 60 * 1_000),
      },
    });

    const claimed = await searchOutboxWorker['claimBatch']();

    expect(claimed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'integration-outbox-expired-lease',
          attempts: 4,
        }),
      ]),
    );
  });

  it('rejects cross-workspace writes at the PostgreSQL boundary', async () => {
    const content = await contentRepository.create(
      'integration-content-workspace-guard',
      'integration-user-a',
      {
        title: 'Workspace A content',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      },
    );
    const foreignFolder = await folderRepository.create(
      'integration-user-b',
      'integration-folder-workspace-b',
      { name: 'Workspace B folder' },
    );

    await expect(
      prisma.content.update({
        where: { id: content.id },
        data: { folderId: foreignFolder.id },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.content.create({
        data: {
          id: 'integration-content-wrong-owner',
          userId: 'integration-user-a',
          workspaceId: 'integration-workspace-b',
          title: 'Wrong workspace owner',
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.folder.create({
        data: {
          id: 'integration-folder-cross-parent',
          userId: 'integration-user-a',
          workspaceId: 'integration-workspace-a',
          parentFolderId: foreignFolder.id,
          name: 'Cross-workspace child',
        },
      }),
    ).rejects.toThrow();

    const ownTag = await prisma.tag.create({
      data: {
        id: 'integration-tag-a',
        userId: 'integration-user-a',
        workspaceId: 'integration-workspace-a',
        name: 'Own tag',
      },
    });
    const foreignTag = await prisma.tag.create({
      data: {
        id: 'integration-tag-b',
        userId: 'integration-user-b',
        workspaceId: 'integration-workspace-b',
        name: 'Foreign tag',
      },
    });

    await expect(
      prisma.contentTag.create({
        data: { contentId: content.id, tagId: foreignTag.id },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.contentTag.create({
        data: { contentId: content.id, tagId: ownTag.id },
      }),
    ).resolves.toMatchObject({ contentId: content.id, tagId: ownTag.id });
  });

  it('rejects block parent relationships across content boundaries', async () => {
    const contentA = await contentRepository.create(
      'integration-block-content-a',
      'integration-user-a',
      {
        title: 'Block content A',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      },
    );
    const contentB = await contentRepository.create(
      'integration-block-content-b',
      'integration-user-a',
      {
        title: 'Block content B',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      },
    );

    await prisma.contentBlock.create({
      data: {
        id: 'integration-block-parent-b',
        contentId: contentB.id,
        type: BlockType.PARAGRAPH,
        sortOrder: 0,
        data: { text: 'Parent from another content' },
      },
    });
    await prisma.contentBlock.create({
      data: {
        id: 'integration-block-child-a',
        contentId: contentA.id,
        type: BlockType.PARAGRAPH,
        sortOrder: 0,
        data: { text: 'Child in content A' },
      },
    });

    await expect(
      blockRepository.move('integration-user-a', 'integration-block-child-a', {
        parentBlockId: 'integration-block-parent-b',
        sortOrder: 1,
      }),
    ).rejects.toThrow('Parent block must belong to the same content');

    await expect(
      prisma.contentBlock.update({
        where: { id: 'integration-block-child-a' },
        data: { parentBlockId: 'integration-block-parent-b' },
      }),
    ).rejects.toThrow();

    const unchanged = await prisma.contentBlock.findUniqueOrThrow({
      where: { id: 'integration-block-child-a' },
    });
    expect(unchanged.parentBlockId).toBeNull();
  });

  it('enforces unique user email at the database boundary', async () => {
    await expect(
      prisma.user.create({
        data: {
          id: 'integration-user-duplicate',
          email: 'integration-a@example.test',
          passwordHash: 'test-hash',
          displayName: 'Duplicate',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('records dead-letter replay audit metadata transactionally', async () => {
    await prisma.searchOutboxEvent.create({
      data: {
        id: 'integration-outbox-dead-letter',
        entityType: SearchOutboxEntityType.CONTENT,
        entityId: 'integration-content-dead-letter',
        userId: 'integration-user-a',
        operation: SearchOutboxOperation.UPSERT,
        status: SearchOutboxStatus.DEAD_LETTER,
        attempts: 12,
        lastError: 'OpenSearch unavailable',
      },
    });

    await prisma.$transaction(async (transaction) => {
      const event = await transaction.searchOutboxEvent.findUniqueOrThrow({
        where: { id: 'integration-outbox-dead-letter' },
      });
      const result = await transaction.searchOutboxEvent.updateMany({
        where: {
          id: event.id,
          status: SearchOutboxStatus.DEAD_LETTER,
        },
        data: {
          status: SearchOutboxStatus.PENDING,
          attempts: 0,
          availableAt: new Date(),
          lockedAt: null,
          processedAt: null,
          lastError: null,
        },
      });
      expect(result.count).toBe(1);
      await transaction.searchOutboxReplayAudit.create({
        data: {
          id: 'integration-replay-audit-1',
          eventId: event.id,
          actor: 'integration-operator',
          reason: 'INC-123: OpenSearch recovered',
          previousAttempts: event.attempts,
        },
      });
    });

    const [event, audit] = await Promise.all([
      prisma.searchOutboxEvent.findUniqueOrThrow({
        where: { id: 'integration-outbox-dead-letter' },
      }),
      prisma.searchOutboxReplayAudit.findUniqueOrThrow({
        where: { id: 'integration-replay-audit-1' },
      }),
    ]);

    expect(event.status).toBe(SearchOutboxStatus.PENDING);
    expect(event.attempts).toBe(0);
    expect(audit).toMatchObject({
      eventId: event.id,
      actor: 'integration-operator',
      reason: 'INC-123: OpenSearch recovered',
      previousAttempts: 12,
    });
  });

  it('retention cleanup removes only old processed events', async () => {
    const oldDate = new Date(Date.now() - 40 * 86_400_000);
    await prisma.searchOutboxEvent.createMany({
      data: [
        {
          id: 'integration-retention-processed',
          entityType: SearchOutboxEntityType.CONTENT,
          entityId: 'retention-processed',
          userId: 'integration-user-a',
          operation: SearchOutboxOperation.UPSERT,
          status: SearchOutboxStatus.PROCESSED,
          processedAt: oldDate,
        },
        {
          id: 'integration-retention-pending',
          entityType: SearchOutboxEntityType.CONTENT,
          entityId: 'retention-pending',
          userId: 'integration-user-a',
          operation: SearchOutboxOperation.UPSERT,
          status: SearchOutboxStatus.PENDING,
          availableAt: oldDate,
        },
        {
          id: 'integration-retention-processing',
          entityType: SearchOutboxEntityType.CONTENT,
          entityId: 'retention-processing',
          userId: 'integration-user-a',
          operation: SearchOutboxOperation.UPSERT,
          status: SearchOutboxStatus.PROCESSING,
          createdAt: oldDate,
        },
        {
          id: 'integration-retention-dead-letter',
          entityType: SearchOutboxEntityType.CONTENT,
          entityId: 'retention-dead-letter',
          userId: 'integration-user-a',
          operation: SearchOutboxOperation.UPSERT,
          status: SearchOutboxStatus.DEAD_LETTER,
          createdAt: oldDate,
        },
      ],
    });

    await prisma.$executeRaw`
      WITH candidates AS (
        SELECT "id"
        FROM "SearchOutboxEvent"
        WHERE "status" = 'PROCESSED'
          AND "processedAt" < NOW() - (30 * INTERVAL '1 day')
        ORDER BY "processedAt" ASC
        LIMIT 1000
      )
      DELETE FROM "SearchOutboxEvent" AS event
      USING candidates
      WHERE event."id" = candidates."id"
    `;

    const retained = await prisma.searchOutboxEvent.findMany({
      where: { id: { startsWith: 'integration-retention-' } },
    });
    expect(retained.map((event) => event.id).sort()).toEqual([
      'integration-retention-dead-letter',
      'integration-retention-pending',
      'integration-retention-processing',
    ]);
  });
});
