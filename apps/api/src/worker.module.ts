import { Module } from '@nestjs/common';

import { LoggerModule } from './common/logger/logger.module';
import { PrismaModule } from './database/prisma/prisma.module';
import { QueueModule } from './common/queue/queue.module';
import { RedisModule } from './common/redis/redis.module';
import { DocumentProcessingWorkerModule } from './modules/document-processing/document-processing.worker.module';
import { OpenSearchModule } from './common/opensearch/opensearch.module';
import { SearchModule } from './modules/search/search.module';
import { SearchOutboxWorker } from './modules/search-outbox/search-outbox.worker';
import { EmbeddingOutboxWorker } from './modules/search/embedding-outbox.worker';
import { InvitationMailWorker } from './modules/organization/invitation-mail.worker';
import { AccountMailWorker } from './modules/auth/account-mail.worker';
import { NotificationEmailWorker } from './modules/notification/notification-email.worker';
import { ManagedObjectDeletionWorker } from './modules/attachment/managed-object-deletion.worker';
import { StorageModule } from './common/storage/storage.module';
import { AccountErasureWorker } from './modules/auth/account-erasure.worker';
import { PersonalArchiveBuilder } from './modules/auth/personal-archive-builder';
import { PersonalArchiveWorker } from './modules/auth/personal-archive.worker';
import { BrowserPushWorker } from './modules/notification/browser-push.worker';
import { DocumentPreviewWorker } from './modules/document-processing/document-preview.worker';
import { MemoryRetentionWorker } from './modules/knowledge-assistant/memory-retention.worker';
import { KnowledgeAssistantModule } from './modules/knowledge-assistant/knowledge-assistant.module';
import { ResearchWorkflowWorker } from './modules/knowledge-assistant/research-workflow.worker';
import { BillingModule } from './modules/billing/billing.module';
import { BillingReconcileWorker } from './modules/billing/billing-reconcile.worker';
import { WorkspaceWebhookWorker } from './modules/developer/workspace-webhook.worker';
import { WorkspaceIntegrationWorker } from './modules/developer/workspace-integration.worker';
import { ContentModule } from './modules/content/content.module';
import { HealthModule } from './modules/health/health.module';
import { WorkerHealth } from './modules/health/worker-health';
import { TracingModule } from './common/telemetry/trace.middleware';

@Module({
  imports: [
    LoggerModule,
    TracingModule,
    RedisModule,
    QueueModule,
    PrismaModule,
    OpenSearchModule,
    SearchModule,
    DocumentProcessingWorkerModule,
    KnowledgeAssistantModule,
    BillingModule,
    ContentModule,
    StorageModule,
    HealthModule,
  ],
  providers: [
    WorkerHealth,
    SearchOutboxWorker,
    EmbeddingOutboxWorker,
    InvitationMailWorker,
    AccountMailWorker,
    NotificationEmailWorker,
    ManagedObjectDeletionWorker,
    AccountErasureWorker,
    PersonalArchiveBuilder,
    PersonalArchiveWorker,
    BrowserPushWorker,
    DocumentPreviewWorker,
    MemoryRetentionWorker,
    ResearchWorkflowWorker,
    BillingReconcileWorker,
    WorkspaceWebhookWorker,
    WorkspaceIntegrationWorker,
  ],
})
export class WorkerModule {}
