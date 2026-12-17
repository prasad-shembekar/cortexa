const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH);

const baseUrl = process.env.WEB_BASE_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({ headless: true });

try {
  const page = await browser.newPage();
  await page.context().grantPermissions(['notifications'], { origin: baseUrl });
  await page.addInitScript(() => {
    let active = null;
    Object.defineProperty(PushManager.prototype, 'getSubscription', {
      value: async () => active,
    });
    Object.defineProperty(PushManager.prototype, 'subscribe', {
      value: async () => {
        active = {
          toJSON: () => ({
            endpoint: 'https://fcm.googleapis.com/fcm/send/browser-fixture',
            keys: { p256dh: 'b'.repeat(87), auth: 'c'.repeat(22) },
          }),
          unsubscribe: async () => { active = null; return true; },
        };
        return active;
      },
    });
  });

  await page.route('**/v1/billing/plans', (route) => route.fulfill({
    headers: { 'access-control-allow-origin': baseUrl, 'access-control-allow-credentials': 'true' },
    json: { data: { PRO: { currency: 'usd', amount: 2400, decimals: 2, interval: 'month', count: 1 }, TEAM: null } },
  }));
  await page.setViewportSize({ width: 390, height: 844 });
  const landing = await page.goto(baseUrl);
  const policy = landing?.headers()['content-security-policy'] ?? '';
  if (!/script-src[^;]*'nonce-[^']+'/.test(policy) || !policy.includes("frame-ancestors 'none'")) {
    throw new Error('The public page must enforce a nonce-based content security policy.');
  }
  await page.getByRole('heading', { name: 'A workspace for the knowledge your team uses' }).waitFor();
  await page.getByRole('link', { name: 'Plans', exact: true }).click();
  await page.getByRole('heading', { name: 'Plans and pricing' }).waitFor();
  await page.getByText('USD 24.00 per month').waitFor();
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (overflows) throw new Error('The public pricing page overflows a mobile viewport.');
  await page.getByRole('link', { name: 'Getting started' }).click();
  await page.getByRole('heading', { name: 'Getting started with Cortexa' }).waitFor();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  await page.getByLabel('Email').waitFor();
  await page.getByLabel('Password').waitFor();
  await page.getByRole('button', { name: 'Sign in' }).waitFor();

  const loginEmail = page.getByLabel('Email');
  const loginPassword = page.getByLabel('Password');
  if ((await loginEmail.getAttribute('required')) === null) {
    throw new Error('Login email must be required');
  }
  if ((await loginPassword.getAttribute('required')) === null) {
    throw new Error('Login password must be required');
  }

  await page.getByRole('link', { name: 'Create one' }).click();
  await page.waitForURL('**/register');
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
  await page.getByLabel('Name').waitFor();
  await page.getByLabel('Email').waitFor();
  await page.getByLabel('Password').waitFor();

  const registerPassword = page.getByLabel('Password');
  if ((await registerPassword.getAttribute('minlength')) !== '8') {
    throw new Error('Registration password must enforce the 8-character minimum');
  }

  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.waitForURL('**/login');

  for (const route of ['/dashboard', '/search', '/assistant', '/settings/security']) {
    await page.goto(`${baseUrl}${route}`);
    await page.waitForURL((url) =>
      url.pathname === '/login' && url.searchParams.get('redirect') === route,
    );
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  }
  const invitationToken = '3'.repeat(64);
  await page.goto(`${baseUrl}/invitations/accept#token=${invitationToken}`);
  await page.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('redirect') === '/invitations/accept');
  if ((await page.evaluate(() => sessionStorage.getItem('cortexa.pending-invitation'))) !== invitationToken) {
    throw new Error('Invitation was lost during the login redirect.');
  }
  const captureFragment = new URLSearchParams({
    title: 'Reviewed capture', url: 'https://capture.example.test/article', text: 'Captured before login.',
  });
  await page.goto(`${baseUrl}/capture#${captureFragment}`);
  await page.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('redirect') === '/capture');

  let accountDeleted = false;
  let archiveRequested = false;
  let organizationDeleted = false;
  let pushEnabled = false;
  let disposableWorkspaceName = 'Disposable workspace';
  let disposableWorkspaceDescription = '';
  let disposableWorkspaceDefault = false;
  let organizationArchiveRequested = false;
  let versionRestored = false;
  let batchFiles = [];
  let batchAttempts = 0;
  let summaryStyle;
  let categoryOverride;
  let reviewedTag;
  let generatedGraph = false;
  let memoryPreference = { enabled: false, retentionDays: 30 };
  let memoryEntries = [];
  let researchRun;
  let researchReads = 0;
  let developerKeys = [];
  let webhookEndpoints = [];
  let webhookDeliveryStatus = 'FAILED';
  let sourceConnections = [];
  let syncReads = 0;
  let fixtureLinked = false;
  let showBulkFixtures = false;
  let bulkArchived = false;
  let bulkRestored = false;
  await page.route('**/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data = [];
    let status = 200;
    let total = 0;
    if (path === '/v1/auth/refresh') data = { accessToken: 'browser-fixture' };
    if (path === '/v1/auth/me') data = {
      sub: 'member', email: 'member@example.test', displayName: 'Member',
      emailVerifiedAt: new Date().toISOString(), notificationEmailAvailable: true, notificationEmailEnabled: false,
    };
    if (path === '/v1/auth/profile' && route.request().method() === 'PATCH') {
      data = { email: 'member@example.test', ...route.request().postDataJSON() };
    }
    if (path === '/v1/notifications/push') {
      if (route.request().method() === 'POST') pushEnabled = true;
      if (route.request().method() === 'DELETE') pushEnabled = false;
      data = { publicKey: 'a'.repeat(87), enabled: pushEnabled };
    }
    if (path === '/v1/activity') {
      const query = new URL(route.request().url()).searchParams;
      const older = query.has('cursor');
      const organization = query.get('scope') === 'organization';
      data = { events: [{
        id: older ? 'older-activity' : 'newest-activity',
        actor: { displayName: 'Member' }, kind: older ? 'CONTENT_TRASHED' : 'COMMENT_ADDED',
        createdAt: new Date().toISOString(),
        content: older ? null : { id: 'activity-document', title: 'Activity document' },
        workspace: organization ? { id: 'sibling-workspace', name: 'Sibling workspace' }
          : { id: 'team-workspace', name: 'Research' },
      }], nextCursor: older ? null : 'older' };
    }
    if (path === '/v1/content/version-fixture') {
      data = {
        id: 'version-fixture', title: versionRestored ? 'Restored version fixture' : 'Version comparison fixture',
        description: 'Version fixture', type: 'NOTE', visibility: 'PRIVATE', favorite: false,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
    }
    if (path === '/v1/content/capture') data = { id: 'version-fixture' };
    if (path === '/v1/assistant/summaries/version-fixture') {
      if (route.request().method() === 'POST') {
        summaryStyle = route.request().postDataJSON().style;
      }
      data = summaryStyle
        ? versionRestored
          ? { status: 'STALE', style: summaryStyle, hasSources: true }
          : {
              status: 'READY', style: summaryStyle, hasSources: true, generatedAt: new Date().toISOString(),
              answer: 'The invoice lists payment terms. [S1]',
              citations: [{
                reference: 'S1', chunkId: 'visual-chunk', attachmentId: 'visual-fixture',
                contentId: 'version-fixture', chunkIndex: 0, excerpt: 'Payment terms',
                title: 'Approved.pdf', similarity: null,
              }],
            }
        : { status: 'EMPTY', hasSources: true };
    }
    if (path === '/v1/assistant/graph/version-fixture' && route.request().method() === 'POST') {
      generatedGraph = true;
      data = { refreshed: true };
    }
    if (path === '/v1/assistant/graph') {
      const source = {
        chunkId: 'visual-chunk', contentId: 'version-fixture', attachmentId: 'visual-fixture',
        title: 'Approved invoice', quote: 'Cortexa issues the Atlas invoice.',
      };
      data = generatedGraph ? {
        nodes: [
          { key: 'ORGANIZATION:cortexa', kind: 'ORGANIZATION', name: 'Cortexa', sources: [source] },
          { key: 'PROJECT:atlas', kind: 'PROJECT', name: 'Atlas', sources: [source] },
        ],
        edges: [{ key: 'atlas-invoice', subject: 'ORGANIZATION:cortexa', object: 'PROJECT:atlas', relation: 'issues', sources: [source] }],
        truncated: false,
      } : { nodes: [], edges: [], truncated: false };
    }
    if (path === '/v1/assistant/memory/preferences') {
      memoryPreference = route.request().postDataJSON();
      data = memoryPreference;
    }
    if (path === '/v1/assistant/memory') {
      if (route.request().method() === 'POST') {
        const { text } = route.request().postDataJSON();
        memoryEntries = [{ id: 'fixture-memory', text, expiresAt: '2027-01-17T00:00:00.000Z', sourceContent: null }];
        data = memoryEntries[0];
      } else {
        data = { preference: memoryPreference, memories: memoryEntries };
      }
    }
    if (path === '/v1/assistant/memory/fixture-memory') {
      if (route.request().method() === 'DELETE') {
        memoryEntries = [];
        data = { deleted: true };
      } else {
        memoryEntries[0].text = route.request().postDataJSON().text;
        data = { updated: true };
      }
    }
    if (path === '/v1/assistant/research') {
      if (route.request().method() === 'POST') {
        const { question, focuses } = route.request().postDataJSON();
        researchRun = { id: 'fixture-research', question, focuses, status: 'AWAITING_APPROVAL', attempts: 0 };
        researchReads = 0;
        data = researchRun;
      } else {
        data = researchRun ? [researchRun] : [];
      }
    }
    if (path === '/v1/assistant/research/fixture-research/approve') {
      researchRun.status = 'QUEUED';
      data = { status: researchRun.status };
    }
    if (path === '/v1/assistant/research/fixture-research/cancel') {
      researchRun.status = 'CANCELLED';
      data = { status: researchRun.status };
    }
    if (path === '/v1/assistant/research/fixture-research') {
      if (researchRun.status === 'QUEUED' && ++researchReads > 1) researchRun.status = 'COMPLETED';
      const complete = researchRun.status === 'COMPLETED';
      data = {
        ...researchRun,
        events: [
          { id: 'created-event', stage: 'AWAITING_APPROVAL', createdAt: new Date().toISOString() },
          ...(complete ? [{ id: 'finished-event', stage: 'COMPLETED', createdAt: new Date().toISOString() }] : []),
        ],
        result: complete ? {
          answer: 'Atlas launch evidence [S1]',
          citations: [{ chunkId: 'atlas-chunk', attachmentId: 'visual-fixture', contentId: 'version-fixture',
            reference: 'S1', title: 'Atlas document', excerpt: 'Atlas launch evidence' }],
        } : null,
      };
    }
    if (path === '/v1/content/version-fixture/attachments') {
      data = [{
        id: 'visual-fixture', contentId: 'version-fixture', originalFileName: 'Approved.pdf',
        mimeType: 'application/pdf', size: 100, storageProvider: 'CLOUDFLARE_R2',
        scanState: 'CLEAN', processingStatus: 'COMPLETED', classification: 'INVOICE',
        classificationOverride: categoryOverride,
        createdAt: new Date().toISOString(),
      }];
    }
    if (path === '/v1/attachments/visual-fixture/classification') {
      categoryOverride = route.request().postDataJSON().classification;
      data = { classification: categoryOverride };
    }
    if (path === '/v1/content/version-fixture/tag-suggestions') {
      data = reviewedTag ? [] : [{ id: 'tag-suggestion', name: 'Finance', source: 'Approved.pdf' }];
    }
    if (path === '/v1/content/version-fixture/tag-suggestions/tag-suggestion') {
      reviewedTag = route.request().postDataJSON().name;
      data = { reviewed: true };
    }
    if (path === '/v1/content/version-fixture/tags' && reviewedTag) {
      data = [{ id: 'reviewed-tag', name: reviewedTag }];
    }
    if (path === '/v1/attachments/quota') {
      data = {
        usedBytes: 1048576, maxBytes: 5368709120, jobsUsed: 2, jobsPerDay: 250,
        resetsAt: '2026-12-17T00:00:00.000Z',
      };
    }
    if (path === '/v1/content/version-fixture/attachment-batches') {
      if (route.request().method() === 'POST') {
        batchFiles = route.request().postDataJSON().files.map(({ name, size }, position) =>
          ({ position, name, size, attachment: null }));
        data = { id: 'fixture-import' };
      } else {
        data = batchFiles.length
          ? [{ id: 'fixture-import', createdAt: new Date().toISOString(), items: batchFiles }]
          : [];
      }
    }
    if (path.startsWith('/v1/content/version-fixture/attachment-batches/fixture-import/files/')) {
      const position = Number(path.split('/').at(-1));
      if (position === 1 && batchAttempts++ === 0) {
        batchFiles[position].failedAt = new Date().toISOString();
        await route.fulfill({ status: 503, json: { message: 'Storage unavailable' } });
        return;
      }
      Object.assign(batchFiles[position], {
        uploadedAt: new Date().toISOString(),
        failedAt: null,
        attachment: { id: `batch-attachment-${position}`, scanState: 'CLEAN', processingStatus: 'COMPLETED' },
      });
      data = { id: batchFiles[position].attachment.id };
    }
    if (path.startsWith('/v1/attachments/visual-fixture/visual/')) {
      await route.fulfill({ contentType: 'image/webp', body: Buffer.from(
        'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64',
      ) });
      return;
    }
    if (path === '/v1/content/version-fixture/versions') {
      data = [{
        id: 'browser-revision', versionNumber: 1, createdAt: new Date().toISOString(),
        createdBy: { id: 'member', displayName: 'Member' },
        snapshot: { title: 'Restored version fixture', format: 2 },
      }];
    }
    if (path === '/v1/content/version-fixture/versions/browser-revision/comparison') {
      data = {
        blocks: { total: 1, changes: [{ id: 'sample-block', before: 'Earlier draft text', current: 'Current draft text' }] },
        attachments: { total: 0, changes: [] },
      };
    }
    if (path === '/v1/content/version-fixture/versions/browser-revision/restore' && route.request().method() === 'POST') {
      versionRestored = true;
    }
    if (path === '/v1/content/version-fixture/links') {
      if (route.request().method() === 'POST') fixtureLinked = true;
      const outgoing = new URL(route.request().url()).searchParams.get('direction') === 'outgoing';
      data = { items: fixtureLinked && outgoing ? [{
        id: 'link-fixture', content: { id: 'related-fixture', title: 'Related fixture', type: 'NOTE' },
      }] : [], nextCursor: null };
    }
    if (path === '/v1/content/version-fixture/links/related-fixture' && route.request().method() === 'DELETE') {
      fixtureLinked = false;
      data = { linked: false };
    }
    if (path === '/v1/content' && new URL(route.request().url()).searchParams.get('search') === 'Related fixture') {
      data = [{ id: 'related-fixture', title: 'Related fixture', type: 'NOTE' }];
    }
    if (showBulkFixtures && (path === '/v1/content' || path === '/v1/content/trash')) {
      const trashed = path.endsWith('/trash');
      const ids = trashed ? (bulkRestored ? [] : ['trash-one', 'trash-two'])
        : (bulkArchived ? [] : ['bulk-one', 'bulk-two']);
      data = ids.map((id) => ({
        id, title: id, description: '', type: 'NOTE', visibility: 'PRIVATE', favorite: false,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        deletedAt: trashed ? new Date().toISOString() : null,
      }));
      total = data.length;
    }
    if (path === '/v1/content/bulk' && route.request().method() === 'POST') {
      const { ids, action } = route.request().postDataJSON();
      if (action === 'ARCHIVE') bulkArchived = true;
      if (action === 'RESTORE') bulkRestored = true;
      data = { changedIds: ids };
    }
    if (path === '/v1/library/transfer/archive') {
      data = { imported: 1, attachmentsQueued: 1, failed: [] };
    }
    if (path === '/v1/library/transfer') {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          json: { format: 'cortexa.workspace.v1', contents: [{ id: 'portable', type: 'NOTE', title: 'Portable note' }] },
          headers: { 'access-control-allow-origin': baseUrl, 'access-control-allow-credentials': 'true' },
        });
        return;
      }
      data = { imported: 1, folderId: 'imported-library' };
    }
    if (path === '/v1/auth/export/archive') {
      if (route.request().method() === 'POST') {
        archiveRequested = true;
        status = 202;
        data = { status: 'QUEUED' };
      } else if (archiveRequested) {
        data = { status: 'READY', expiresAt: new Date(Date.now() + 60_000).toISOString() };
      } else {
        data = { status: 'NONE' };
      }
    }
    if (path === '/v1/auth/export/archive/ticket') data = { ticket: 'a'.repeat(64) };
    if (path === '/v1/organizations/deletion-fixture/export/archive') {
      if (route.request().method() === 'POST') {
        organizationArchiveRequested = true;
        status = 202;
      }
      data = organizationArchiveRequested
        ? { status: 'READY', expiresAt: new Date(Date.now() + 60_000).toISOString() }
        : { status: 'NONE' };
    }
    if (path === '/v1/organizations/deletion-fixture/export/archive/ticket') {
      data = { ticket: 'b'.repeat(64) };
    }
    if (path === '/v1/auth/export/archive/download') {
      const ticket = route.request().postData();
      const personal = ticket === `ticket=${'a'.repeat(64)}`;
      if (!personal && ticket !== `ticket=${'b'.repeat(64)}`) {
        throw new Error('The archive ticket must be sent only in the download form.');
      }
      await route.fulfill({
        body: 'archive fixture',
        headers: { 'content-disposition': `attachment; filename="cortexa-${personal ? 'personal-workspace' : 'organization'}.tar.gz"` },
      });
      return;
    }
    if (path === '/v1/auth/account/deletion' && route.request().method() === 'POST') {
      accountDeleted = true;
      status = 202;
      data = { accepted: true };
    }
    if (path === '/v1/organizations/deletion-fixture/deletion' && route.request().method() === 'POST') {
      organizationDeleted = true;
      status = 202;
      data = { accepted: true };
    }
    if (path === '/v1/organizations/deletion-fixture/audit') {
      data = { events: [], nextCursor: null };
    }
    if (path === '/v1/organizations/deletion-fixture/billing') {
      data = {
        configured: true, availablePlans: ['PRO'], plan: 'PRO', status: 'active', canOpenPortal: true,
        canStartCheckout: false, periodEnd: '2027-01-17T00:00:00.000Z',
        usage: { usedBytes: 50000, maxBytes: 53687091200, jobsUsed: 12, jobsPerDay: 2000 },
        ai: { inputTokens: 600, outputTokens: 200, tokenLimit: 1000000, costMicroUsd: 23400, requests: 2, estimatedRequests: 1 },
        invoices: [{ id: 'in_browser', number: 'CX-2026-01', status: 'paid', amountDue: 2000,
          amountPaid: 2000, currency: 'usd', issuedAt: '2026-12-17T00:00:00.000Z' }],
      };
    }
    if (path === '/v1/organizations/deletion-fixture/developer/keys') {
      if (route.request().method() === 'POST') {
        const { workspaceId, label, scopes } = route.request().postDataJSON();
        const record = { id: 'key-browser-fixture', workspaceId, label, scopes, requests: 0,
          expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null, lastUsedAt: null };
        developerKeys = [record];
        data = { ...record, secret: 'cxk_browser_fixture_once' };
      } else {
        data = developerKeys;
      }
    }
    if (path === '/v1/organizations/deletion-fixture/developer/keys/key-browser-fixture' && route.request().method() === 'DELETE') {
      developerKeys[0].revokedAt = new Date().toISOString();
      data = { revoked: true };
    }
    if (path === '/v1/organizations/deletion-fixture/developer/webhooks') {
      if (route.request().method() === 'POST') {
        const { workspaceId, label, url, eventKinds } = route.request().postDataJSON();
        const endpoint = { id: 'fixture-webhook', workspaceId, label, eventKinds, host: new URL(url).hostname, revokedAt: null };
        webhookEndpoints = [endpoint];
        data = { endpoint, secret: 'browser_webhook_signing_fixture' };
      } else {
        data = { endpoints: webhookEndpoints, configured: true };
      }
    }
    if (path === '/v1/organizations/deletion-fixture/developer/webhooks/fixture-webhook/deliveries') {
      data = [{ id: 'fixture-delivery', status: webhookDeliveryStatus, attempts: 1, statusCode: 503,
        createdAt: new Date().toISOString(), event: { kind: 'CONTENT_CREATED' } }];
    }
    if (path === '/v1/organizations/deletion-fixture/developer/webhooks/fixture-webhook/deliveries/fixture-delivery/replay') {
      webhookDeliveryStatus = 'PENDING';
      data = { queued: true };
    }
    if (path === '/v1/organizations/deletion-fixture/developer/integrations') {
      if (route.request().method() === 'POST') {
        const { label, provider, target, workspaceId } = route.request().postDataJSON();
        const connection = { id: 'fixture-connection', label, provider, target, workspaceId, status: 'QUEUED',
          lastSyncAt: null, lastError: null, successfulSyncs: 0, failedSyncs: 0, content: null };
        sourceConnections = [connection];
        data = connection;
      } else {
        if (sourceConnections[0]?.status === 'QUEUED' && ++syncReads > 1) {
          Object.assign(sourceConnections[0], { status: 'HEALTHY', successfulSyncs: 1, lastSyncAt: new Date().toISOString(),
            content: { id: 'version-fixture', title: 'Browser source fixture' } });
        }
        data = { configured: true, connections: sourceConnections };
      }
    }
    if (path === '/v1/organizations/deletion-fixture/developer/integrations/fixture-connection' && route.request().method() === 'DELETE') {
      sourceConnections[0].status = 'DISCONNECTED';
      data = { disconnected: true };
    }
    if (path === '/v1/organizations/deletion-fixture/workspaces/deletion-workspace/settings'
      && route.request().method() === 'PATCH') {
      const settings = route.request().postDataJSON();
      disposableWorkspaceName = settings.name;
      disposableWorkspaceDescription = settings.description;
      disposableWorkspaceDefault = settings.makeDefault;
      data = { id: 'deletion-workspace', name: disposableWorkspaceName };
    }
    if (accountDeleted && path === '/v1/auth/refresh' && route.request().method() === 'POST') {
      status = 401;
    }
    if (path === '/v1/auth/password/forgot') data = { accepted: true };
    if (path === '/v1/auth/password/reset') data = { reset: true };
    if (path === '/v1/auth/verification/confirm') data = { verified: true };
    if (path === '/v1/auth/sessions') {
      const date = new Date().toISOString();
      data = [
        { id: 'this-device', userAgent: 'Browser fixture', current: true, createdAt: date, expiresAt: date, lastSeenAt: date },
        { id: 'other-device', userAgent: 'Other browser fixture', current: false, createdAt: date, expiresAt: date, lastSeenAt: date },
      ];
    }
    if (path === '/v1/organizations/invitations/accept') {
      data = { organizationId: 'team', organizationName: 'Test organization', role: 'MEMBER' };
    }
    if (path === '/v1/organizations') {
      data = [{
        id: 'team', name: 'Test organization', members: [{ role: 'MEMBER' }],
        workspaces: [{ id: 'team-workspace', name: 'Research' }],
      }];
      if (!organizationDeleted) data.push({
        id: 'deletion-fixture', name: 'Disposable organization', members: [{ role: 'OWNER' }],
        workspaces: [{
          id: 'deletion-workspace',
          name: disposableWorkspaceName,
          description: disposableWorkspaceDescription,
          isDefault: disposableWorkspaceDefault,
        }],
      });
    }
    await route.fulfill({
      status,
      json: { success: true, data, meta: { total, page: 1, limit: 20, totalPages: total ? 1 : 0 } },
      headers: {
        'access-control-allow-origin': baseUrl,
        'access-control-allow-credentials': 'true',
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'access-control-allow-headers': 'Authorization, Content-Type, X-Workspace-Id',
      },
    });
  });

  await page.goto(`${baseUrl}/capture`);
  await page.getByRole('heading', { name: 'Quick capture' }).waitFor();
  if (await page.getByLabel('Captured text').inputValue() !== 'Captured before login.') throw new Error('Capture draft was lost during sign-in.');
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/content/capture'
        && request.postDataJSON()?.title === 'Reviewed capture'),
    page.getByRole('button', { name: 'Save capture' }).click(),
  ]);
  await page.waitForURL('**/information/version-fixture');
  await page.goto(`${baseUrl}/login`);
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.waitForURL('**/forgot-password');
  await page.getByRole('heading', { name: 'Forgot password' }).waitFor();
  await page.getByRole('textbox', { name: 'Email' }).fill('member@example.test');
  const [forgotResponse] = await Promise.all([
    page.waitForResponse((response) =>
      new URL(response.url()).pathname === '/v1/auth/password/forgot'
      && response.request().method() === 'POST'),
    page.getByRole('button', { name: 'Send email' }).click(),
  ]);
  if (!forgotResponse.ok()) throw new Error(`Password recovery returned HTTP ${forgotResponse.status()}`);
  await page.getByText('If that address is eligible, a link will be sent.', { exact: false }).waitFor();
  const resetToken = 'c'.repeat(64);
  await page.goto(`${baseUrl}/reset-password#token=${resetToken}`);
  await page.getByLabel('New password').fill('replacement browser password');
  await Promise.all([
    page.waitForRequest((request) => new URL(request.url()).pathname === '/v1/auth/password/reset'
      && request.method() === 'POST' && request.postDataJSON()?.token === resetToken),
    page.getByRole('button', { name: 'Reset password' }).click(),
  ]);
  await page.getByRole('status').filter({ hasText: 'previous sessions were revoked' }).waitFor();
  if (new URL(page.url()).hash !== '') throw new Error('Used password reset fragment remained in history');
  await page.goto(`${baseUrl}/verify-email#token=${'d'.repeat(64)}`);
  await page.getByRole('button', { name: 'Verify your email' }).click();
  await page.getByRole('status').filter({ hasText: 'Your email is verified' }).waitFor();

  await page.goto(`${baseUrl}/information`);
  const workspace = page.getByLabel('Workspace', { exact: true });
  await workspace.getByRole('option', { name: 'Research' }).waitFor({ state: 'attached' });
  const contentRequest = (id) => page.waitForRequest((request) =>
    new URL(request.url()).pathname === '/v1/content'
      && request.method() === 'GET'
      && (request.headers()['x-workspace-id'] ?? '') === id,
  );
  await Promise.all([contentRequest('team-workspace'), workspace.selectOption('team-workspace')]);
  await workspace.getByRole('option', { name: 'Research' }).waitFor({ state: 'attached' });
  if (await workspace.inputValue() !== 'team-workspace') throw new Error('Workspace selection was lost across navigation.');
  await Promise.all([contentRequest(''), workspace.selectOption('')]);
  await page.goto(`${baseUrl}/activity`);
  await page.getByRole('heading', { name: 'Workspace activity' }).waitFor();
  const activityLink = page.getByRole('link', { name: 'Activity document' });
  await activityLink.waitFor();
  if (await activityLink.getAttribute('href') !== '/information/activity-document#discussion') {
    throw new Error('Discussion activity must link to its source discussion.');
  }
  await page.getByRole('button', { name: 'Load older activity' }).click();
  await page.getByText('a document in trash', { exact: false }).waitFor();
  await Promise.all([contentRequest('team-workspace'), workspace.selectOption('team-workspace')]);
  await page.goto(`${baseUrl}/activity`);
  await page.getByLabel('Show activity from').selectOption('organization');
  await page.getByRole('heading', { name: 'Organization activity' }).waitFor();
  await page.getByRole('button', { name: 'Activity document' }).waitFor();
  await page.getByText('Sibling workspace', { exact: true }).waitFor();
  await Promise.all([contentRequest(''), workspace.selectOption('')]);

  await page.goto(`${baseUrl}/information/version-fixture`);
  const category = page.getByRole('combobox', { name: 'Category' });
  await category.selectOption('AGREEMENT');
  await page.waitForFunction(() => document.querySelector('select option:checked[value="AGREEMENT"]'));
  await page.getByLabel('Suggested tag from Approved.pdf').fill('Accounts payable');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Accounts payable tag' }).waitFor();
  await page.getByLabel('Summary style').selectOption('BRIEF');
  await page.getByRole('button', { name: 'Generate AI summary' }).click();
  await page.getByText('The invoice lists payment terms. [S1]', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('The invoice lists payment terms. [S1]', { exact: true }).waitFor();
  await page.getByText('Source excerpts (1)', { exact: true }).click();
  await page.getByRole('link', { name: '[S1] Approved.pdf · excerpt 1' }).click();
  await page.waitForURL((url) => url.hash === '#attachment-visual-fixture');
  await page.getByText('Document graph', { exact: true }).click();
  await page.getByRole('button', { name: 'Refresh from approved sources' }).click();
  await page.getByRole('button', { name: 'Cortexa organization' }).click();
  await page.getByRole('button', { name: 'Atlas', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Approved invoice' }).waitFor();
  await page.getByText('Visual preview', { exact: true }).click();
  await page.getByRole('img', { name: 'Scan-approved attachment preview' }).waitFor();
  const largerPreview = page.waitForResponse((response) =>
    response.url().endsWith('/attachments/visual-fixture/visual/preview') && response.ok());
  await page.getByRole('button', { name: 'View larger preview' }).click();
  await largerPreview;
  await page.getByRole('heading', { name: 'Version history' }).waitFor();
  await page.getByText('Compare with current version', { exact: true }).click();
  await page.getByText('Earlier draft text', { exact: false }).waitFor();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.getByRole('heading', { name: 'Restored version fixture' }).waitFor();
  await page.getByText('The sources changed. Regenerate to see the current summary.', { exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Find content to link' }).fill('Related fixture');
  await page.getByLabel('Link target').selectOption('related-fixture');
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByRole('link', { name: 'Related fixture' }).waitFor();
  await page.getByRole('button', { name: 'Remove link to Related fixture' }).click();
  await page.getByRole('link', { name: 'Related fixture' }).waitFor({ state: 'hidden' });
  await page.getByText('Import files', { exact: true }).click();
  await page.getByText('2 of 250 processing requests today.', { exact: false }).waitFor();
  const secondFile = { name: 'second.txt', mimeType: 'text/plain', buffer: Buffer.from('second') };
  await page.getByLabel('Select files to import').setInputFiles([
    { name: 'first.txt', mimeType: 'text/plain', buffer: Buffer.from('first') }, secondFile,
  ]);
  const secondImport = page.getByRole('listitem').filter({ hasText: 'second.txt' });
  await secondImport.getByText('Upload failed').waitFor();
  await page.reload();
  await page.getByText('Import files', { exact: true }).click();
  await secondImport.getByLabel('Choose original file for second.txt').setInputFiles(secondFile);
  await secondImport.getByText('Ready', { exact: true }).waitFor();

  await page.goto(`${baseUrl}/assistant`);
  await page.getByText('Private assistant memory', { exact: true }).click();
  await page.getByLabel('Use my saved memory').check();
  await page.getByRole('button', { name: 'Save memory settings' }).click();
  await page.getByLabel('Memory note', { exact: true }).fill('Prefer compact Atlas updates');
  await page.getByRole('button', { name: 'Save memory note' }).click();
  await page.getByText('Prefer compact Atlas updates', { exact: true }).waitFor();
  const memoryPanel = page.locator('details').filter({ hasText: 'Private assistant memory' });
  await memoryPanel.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Edit memory note', { exact: true }).fill('Prefer bullet points for Atlas');
  await page.getByRole('button', { name: 'Save note edit' }).click();
  await page.getByText('Prefer bullet points for Atlas', { exact: true }).waitFor();
  page.once('dialog', (dialog) => dialog.accept());
  await memoryPanel.getByRole('button', { name: 'Delete note' }).click();
  await page.getByText('Prefer bullet points for Atlas', { exact: true }).waitFor({ state: 'hidden' });
  await page.getByText('Research workflows', { exact: true }).click();
  await page.getByLabel('Research question').fill('When does Atlas launch?');
  await page.getByLabel('Focus areas, one per line (optional)').fill('Release dates');
  await page.getByRole('button', { name: 'Create research plan' }).click();
  await page.getByText('Focus areas · Release dates', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Approve and run' }).click();
  await page.getByText('Atlas launch evidence [S1]', { exact: true }).waitFor();
  await page.getByRole('link', { name: '[S1] Atlas document' }).waitFor();
  await page.getByText('Execution history', { exact: true }).click();
  await page.getByText('Plan created', { exact: false }).waitFor();

  showBulkFixtures = true;
  await page.goto(`${baseUrl}/information`);
  await page.getByText('Import or export library', { exact: true }).click();
  const [libraryDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export library JSON' }).click(),
  ]);
  if (libraryDownload.suggestedFilename() !== 'cortexa-library.json') throw new Error('Portable export filename is wrong.');
  await page.getByLabel('Cortexa library file').setInputFiles({
    name: 'cortexa-library.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'cortexa.workspace.v1', contents: [{ id: 'portable', title: 'Portable note', type: 'NOTE' }] })),
  });
  await page.getByRole('button', { name: 'Import library' }).click();
  await page.getByText(/Imported \d+ documents into a new library folder/).waitFor();
  await page.getByLabel('Cortexa library file').setInputFiles({
    name: 'workspace.tar.gz', mimeType: 'application/gzip', buffer: Buffer.from('archive fixture'),
  });
  await page.getByRole('button', { name: 'Import library' }).click();
  await page.getByText(/1 attachments queued for scanning/).waitFor();
  await page.getByRole('status').filter({ hasText: 'Imported 1 documents' }).waitFor();
  await page.getByRole('button', { name: 'Select items' }).click();
  await page.getByRole('checkbox', { name: 'Select all on this page' }).check();
  const waitForBulk = (action, first, second) => page.waitForRequest((request) => {
    if (new URL(request.url()).pathname !== '/v1/content/bulk' || request.method() !== 'POST') return false;
    const payload = request.postDataJSON();
    return payload.action === action && payload.ids.length === 2 && payload.ids.includes(first) && payload.ids.includes(second);
  });
  await Promise.all([waitForBulk('ARCHIVE', 'bulk-one', 'bulk-two'), page.getByRole('button', { name: 'Apply to selected' }).click()]);
  await page.getByRole('checkbox', { name: 'Select bulk-one' }).waitFor({ state: 'hidden' });
  await page.goto(`${baseUrl}/trash`);
  await page.getByRole('checkbox', { name: 'Select all on this page' }).check();
  await Promise.all([waitForBulk('RESTORE', 'trash-one', 'trash-two'), page.getByRole('button', { name: 'Apply to selected' }).click()]);
  await page.getByRole('heading', { name: 'Trash is empty' }).waitFor();
  showBulkFixtures = false;

  await page.goto(`${baseUrl}/settings/security`);
  await page.getByRole('heading', { name: 'Session security' }).waitFor();
  const otherDevice = page.getByText('Other browser fixture');
  await otherDevice.waitFor();
  page.once('dialog', (dialog) => dialog.accept());
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/auth/sessions/other-device'
      && request.method() === 'DELETE',
    ),
    page.getByRole('button', { name: 'Revoke session' }).click(),
  ]);
  await otherDevice.waitFor({ state: 'hidden' });
  await page.getByText('Current session', { exact: true }).waitFor();

  await page.goto(`${baseUrl}/settings/account`);
  await page.getByRole('heading', { name: 'Account settings' }).waitFor();
  await page.getByRole('checkbox', { name: /Email workspace replies and mentions/ }).check();
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/auth/profile'
      && request.method() === 'PATCH'
      && request.postDataJSON()?.notificationEmailEnabled === true,
    ),
    page.getByRole('button', { name: 'Save preferences' }).click(),
  ]);
  await page.getByText('Account preferences saved.').waitFor();
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/notifications/push'
        && request.method() === 'POST'
        && request.postDataJSON()?.endpoint === 'https://fcm.googleapis.com/fcm/send/browser-fixture',
    ),
    page.getByRole('button', { name: 'Enable browser notifications' }).click(),
  ]);
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/notifications/push' && request.method() === 'DELETE',
    ),
    page.getByRole('button', { name: 'Disable browser notifications' }).click(),
  ]);
  await page.getByRole('button', { name: 'Prepare full archive' }).click();
  await page.getByRole('status').filter({ hasText: 'Preparing your archive' }).waitFor();
  const [archiveDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download full archive' }).click(),
  ]);
  if (archiveDownload.suggestedFilename() !== 'cortexa-personal-workspace.tar.gz') {
    throw new Error('The browser did not receive the native archive download.');
  }

  await page.goto(`${baseUrl}/invitations/accept`);
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/organizations/invitations/accept'
      && request.postDataJSON()?.token === invitationToken,
    ),
    page.getByRole('button', { name: 'Accept invitation' }).click(),
  ]);
  await page.getByText('You have joined Test organization as member.').waitFor();

  await page.goto(`${baseUrl}/organizations`);
  await page.getByRole('button', { name: /Disposable organization/ }).click();
  await page.getByText('Billing and usage', { exact: true }).click();
  await page.getByRole('heading', { name: 'Pro plan' }).waitFor();
  await page.getByRole('cell', { name: 'CX-2026-01' }).waitFor();
  await page.getByRole('button', { name: 'Open billing portal' }).waitFor();
  await page.getByText('Workspace API keys', { exact: true }).click();
  await page.getByLabel('Key name', { exact: true }).fill('Browser server integration');
  await page.getByLabel('Search workspace', { exact: true }).check();
  await page.getByRole('button', { name: 'Create API key' }).click();
  const secret = page.getByLabel('API key secret', { exact: true });
  await secret.waitFor();
  if (await secret.inputValue() !== 'cxk_browser_fixture_once') throw new Error('Created key was not shown once.');
  await page.getByRole('button', { name: 'Hide key' }).click();
  await secret.waitFor({ state: 'hidden' });
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Revoke key' }).click();
  await page.getByText('Revoked', { exact: true }).waitFor();
  await page.getByText('Outgoing webhooks', { exact: true }).click();
  await page.getByLabel('Endpoint name', { exact: true }).fill('Browser webhook consumer');
  await page.getByLabel('Destination URL', { exact: true }).fill('https://receivers.example.com/hook');
  await page.getByRole('button', { name: 'Create webhook' }).click();
  await page.getByLabel('Webhook signing secret', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Hide signing secret' }).click();
  await page.getByRole('button', { name: 'Delivery history' }).click();
  await page.getByRole('button', { name: 'Retry delivery' }).click();
  await page.getByText('Content created · pending', { exact: false }).waitFor();
  await page.getByText('Source integrations', { exact: true }).click();
  await page.getByLabel('Connection name', { exact: true }).fill('Browser source fixture');
  await page.getByLabel('Repository owner/name', { exact: true }).fill('cortexa/release-notes');
  await page.getByLabel('Read-only provider token', { exact: true }).fill('browser_fixture_token_read_only');
  await page.getByRole('button', { name: 'Connect source' }).click();
  await page.getByRole('link', { name: 'Open imported note' }).waitFor();
  await page.getByText('cortexa/release-notes · Up to date', { exact: true }).waitFor();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Disconnect source' }).click();
  await page.getByText('cortexa/release-notes · Disconnected', { exact: true }).waitFor();
  await page.getByText('Organization and workspace settings', { exact: true }).click();
  await page.getByLabel('Name for Disposable workspace').fill('Renamed workspace');
  await page.getByLabel('Description for Disposable workspace').fill('Release fixtures and handover notes');
  await page.getByLabel('Make Disposable workspace the default workspace').check();
  await page.getByRole('button', { name: 'Save workspace settings' }).click();
  await page.getByText('Workspace settings saved.').waitFor();
  await page.getByText('Renamed workspace', { exact: true }).waitFor();
  await page.getByRole('paragraph').filter({ hasText: 'Release fixtures and handover notes' }).waitFor();
  await page.getByRole('button', { name: 'Open default workspace' }).waitFor();
  await page.getByText('Organization data archive', { exact: true }).click();
  await page.getByRole('button', { name: 'Prepare full archive' }).click();
  const [organizationArchive] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download full archive' }).click(),
  ]);
  if (organizationArchive.suggestedFilename() !== 'cortexa-organization.tar.gz') {
    throw new Error('The browser did not receive the organization archive.');
  }
  await page.getByText('Delete organization', { exact: true }).click();
  await page.getByLabel('Type Disposable organization to confirm').fill('Disposable organization');
  await page.getByLabel('Password to confirm organization deletion').fill('browser organization password');
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/organizations/deletion-fixture/deletion'
        && request.postDataJSON()?.currentPassword === 'browser organization password',
    ),
    page.getByRole('button', { name: 'Permanently delete organization' }).click(),
  ]);
  await page.getByText('Organization deletion requested. Its workspaces are now unavailable.').waitFor();
  await page.getByRole('button', { name: /Disposable organization/ }).waitFor({ state: 'hidden' });

  await page.goto(`${baseUrl}/settings/account`);
  await page.getByRole('heading', { name: 'Account settings' }).waitFor();
  await page.getByText('Delete account', { exact: true }).click();
  await page.getByLabel('Password to confirm deletion').fill('browser fixture password');
  const deleteButton = page.getByRole('button', { name: 'Permanently delete my account' });
  await deleteButton.click();
  if (accountDeleted) throw new Error('Account deletion was submitted without confirmation.');
  await page.getByRole('checkbox', { name: 'I understand that this action is permanent.' }).check();
  await Promise.all([
    page.waitForRequest((request) =>
      new URL(request.url()).pathname === '/v1/auth/account/deletion'
        && request.method() === 'POST'
        && request.postDataJSON()?.currentPassword === 'browser fixture password',
    ),
    deleteButton.click(),
  ]);
  await page.waitForURL('**/login?deleted=1');
  await page.getByRole('status').filter({ hasText: 'Account deletion was requested' }).waitFor();
  console.log('Browser smoke journeys passed for account security, workspace activity and settings, archive download, and organization and account deletion.');
} finally {
  await browser.close();
}
