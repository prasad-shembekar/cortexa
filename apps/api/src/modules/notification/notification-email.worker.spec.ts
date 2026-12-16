import { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { LoggerService } from '../../common/logger/logger.service';
import { NotificationEmailWorker } from './notification-email.worker';

describe('NotificationEmailWorker', () => {
  const findFirst = jest.fn();
  const updateMany = jest.fn();
  const worker = new NotificationEmailWorker(
    { notification: { findFirst, updateMany } } as unknown as PrismaService,
    new ConfigService({
      INVITATION_MAIL_ORIGIN: 'https://cortexa.example.test',
      INVITATION_MAIL_API_KEY: 'fixture-key',
      INVITATION_MAIL_FROM: 'sender@example.test',
    }),
    {} as LoggerService,
  );
  const claim = { id: 'notice-1', userId: 'member-1', emailAttempts: 1 };
  const scope = {
    id: claim.id,
    emailAttempts: claim.emailAttempts,
    emailAvailableAt: { not: null },
    emailSentAt: null,
  };

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it('suppresses delivery when the member is no longer eligible', async () => {
    findFirst.mockResolvedValue(null);
    const request = jest.spyOn(global, 'fetch');
    await worker['deliver'](claim);
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        ...scope,
        workspace: {
          organization: { members: { some: { userId: claim.userId } } },
        },
        content: { deletedAt: null },
        user: {
          emailVerifiedAt: { not: null },
          notificationEmailEnabled: true,
          deletedAt: null,
        },
      },
      select: { user: { select: { email: true } } },
    });
    expect(request).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledWith({
      where: scope,
      data: { emailAvailableAt: null, emailLastError: 'RECIPIENT_UNAVAILABLE' },
    });
  });

  it('retries provider rate limiting using the stable notification key', async () => {
    findFirst.mockResolvedValue({ user: { email: 'member@example.test' } });
    const request = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 429 }));
    await worker['deliver'](claim);
    const headers = new Headers(request.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Idempotency-Key')).toBe(
      'cortexa-notification/' + claim.id,
    );
    const [write] = updateMany.mock.calls[0] as [
      {
        data: {
          emailSentAt: Date | null;
          emailAvailableAt: Date;
          emailLastError: string;
        };
      },
    ];
    expect(write.data.emailAvailableAt).toBeInstanceOf(Date);
    expect(write.data.emailSentAt).toBeNull();
    expect(write.data.emailLastError).toBe('PROVIDER_HTTP_429');
  });
});
