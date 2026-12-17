import { lookup } from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { checkServerIdentity } from 'node:tls';

const unavailableV4 = new BlockList();
const unavailableV6 = new BlockList();
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

for (const [range, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  unavailableV4.addSubnet(range, prefix, 'ipv4');
for (const [range, prefix] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const)
  unavailableV6.addSubnet(range, prefix, 'ipv6');

export function publicDestination(address: string) {
  const family = isIP(address);
  if (family === 4) return !unavailableV4.check(address, 'ipv4');
  if (family === 6) {
    return (
      globalV6.check(address, 'ipv6') && !unavailableV6.check(address, 'ipv6')
    );
  }
  return false;
}

export function publicHttpsUrl(raw: string) {
  if (raw.length > 2048) throw new Error('Webhook destination is too long.');
  const url = new URL(raw);
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    url.hash ||
    !url.hostname.includes('.') ||
    url.hostname.endsWith('.') ||
    isIP(url.hostname) ||
    [
      '.local',
      '.localhost',
      '.internal',
      '.home.arpa',
      '.test',
      '.invalid',
    ].some((suffix) => url.hostname.endsWith(suffix))
  ) {
    throw new Error('Provide a public HTTPS domain.');
  }
  return url;
}

export async function resolvePublicAddresses(
  hostname: string,
  signal: AbortSignal,
  resolve: (
    hostname: string,
    options: { all: true },
  ) => Promise<LookupAddress[]> = lookup,
) {
  signal.throwIfAborted();
  let cancel: (() => void) | undefined;
  try {
    const addresses = await Promise.race([
      resolve(hostname, { all: true }),
      new Promise<never>((_resolve, reject) => {
        cancel = () => reject(new Error('Destination lookup timed out.'));
        signal.addEventListener('abort', cancel, { once: true });
      }),
    ]);
    if (
      !addresses.length ||
      addresses.some(({ address }) => !publicDestination(address))
    ) {
      throw new Error('Destination resolved outside the public internet.');
    }
    return addresses;
  } finally {
    if (cancel) signal.removeEventListener('abort', cancel);
  }
}

export async function postPublicHttps(
  raw: string,
  body: string,
  headers: Record<string, string>,
) {
  const url = publicHttpsUrl(raw);
  const signal = AbortSignal.timeout(8000);
  const [destination] = await resolvePublicAddresses(url.hostname, signal);
  return new Promise<number>((resolve, reject) => {
    const outgoing = request(
      {
        hostname: destination.address,
        servername: url.hostname,
        checkServerIdentity: (_host, cert) =>
          checkServerIdentity(url.hostname, cert),
        path: url.pathname + url.search,
        method: 'POST',
        port: 443,
        agent: false,
        headers: {
          ...headers,
          Host: url.hostname,
          'Content-Type': 'application/json',
          'Content-Length': String(Buffer.byteLength(body)),
        },
        signal,
      },
      (response) => {
        resolve(response.statusCode ?? 502);
        response.destroy();
      },
    );
    outgoing.once('error', reject);
    outgoing.end(body);
  });
}
