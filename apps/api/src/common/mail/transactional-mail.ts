import type { ConfigService } from '@nestjs/config';

export async function sendTransactionalMail(
  config: ConfigService,
  message: {
    idempotencyKey: string;
    to: string;
    subject: string;
    text: string;
  },
) {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization:
          'Bearer ' + config.getOrThrow<string>('INVITATION_MAIL_API_KEY'),
        'Content-Type': 'application/json',
        'Idempotency-Key': message.idempotencyKey,
      },
      body: JSON.stringify({
        from: config.getOrThrow<string>('INVITATION_MAIL_FROM'),
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel().catch(() => undefined);
    return {
      accepted: response.ok,
      retryable:
        [408, 409, 429].includes(response.status) || response.status >= 500,
      error: 'PROVIDER_HTTP_' + response.status,
    };
  } catch {
    return { accepted: false, retryable: true, error: 'PROVIDER_UNREACHABLE' };
  }
}
