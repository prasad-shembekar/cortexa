declare module 'web-push' {
  export function generateRequestDetails(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: {
      TTL: number;
      topic: string;
      vapidDetails: { subject: string; publicKey: string; privateKey: string };
    },
  ): { headers: Record<string, string | number>; body: Buffer };
}
