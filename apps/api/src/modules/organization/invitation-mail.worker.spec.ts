import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { invitationMailToken } from './invitation-mail';
import { InvitationMailWorker } from './invitation-mail.worker';

describe('InvitationMailWorker', () => {
  const key = '8'.repeat(64);
  const id = 'test-invite';
  const token = invitationMailToken(id, key);
  const job = {
    id,
    email: 'member@example.test',
    tokenHash: createHash('sha256').update(token).digest('hex'),
    mailAttempts: 1,
  };
  const organizationInvitation = {
    findFirst: jest.fn(),
    updateMany: jest.fn(),
  };
  const worker = new InvitationMailWorker(
    { organizationInvitation } as unknown as PrismaService,
    new ConfigService({
      INVITATION_MAIL_API_KEY: 'fixture',
      INVITATION_MAIL_TOKEN_KEY: key,
      INVITATION_MAIL_FROM: 'mailer@example.test',
      INVITATION_MAIL_ORIGIN: 'https://app.example.test',
    }),
    {} as LoggerService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    organizationInvitation.findFirst.mockResolvedValue({ id });
  });

  afterEach(() => jest.restoreAllMocks());

  it('uses a stable idempotency key and puts the invite token in the URL fragment', async () => {
    const send = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    await worker['deliver'](job);
    const [url, request] = send.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(new Headers(request?.headers).get('idempotency-key')).toBe(
      'cortexa-invitation/' + id,
    );
    if (typeof request?.body !== 'string')
      throw new Error('Expected JSON mail payload');
    expect(request.body).toContain(
      'https://app.example.test/invitations/accept#token=' + token,
    );
    expect(organizationInvitation.updateMany).toHaveBeenCalledWith({
      where: { id, status: 'PENDING', mailStatus: 'SENDING', mailAttempts: 1 },
      data: { mailStatus: 'SENT', mailAvailableAt: null, mailError: null },
    });
  });

  it('skips mail when the invitation was revoked before sending', async () => {
    organizationInvitation.findFirst.mockResolvedValue(null);
    const send = jest.spyOn(global, 'fetch');
    await worker['deliver'](job);
    expect(send).not.toHaveBeenCalled();
  });

  it('retries transient provider failures and stops after the final attempt', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 503 }));
    await worker['deliver'](job);
    await worker['deliver']({ ...job, mailAttempts: 8 });
    expect(
      organizationInvitation.updateMany.mock.calls.map(
        ([value]) =>
          (value as { data: { mailStatus: string } }).data.mailStatus,
      ),
    ).toEqual(['QUEUED', 'FAILED']);
  });
});
