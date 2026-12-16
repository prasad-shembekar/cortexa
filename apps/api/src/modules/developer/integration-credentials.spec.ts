import { randomBytes } from 'node:crypto';
import {
  openIntegrationCredentials,
  sealIntegrationCredentials,
} from './integration-credentials';

describe('encrypted integration credentials', () => {
  it('binds credentials to the connection and detects tampering', () => {
    const key = randomBytes(32);
    const first = sealIntegrationCredentials(
      key,
      'webhook:first',
      'test credential',
    );
    const second = sealIntegrationCredentials(
      key,
      'webhook:first',
      'test credential',
    );
    expect(first).not.toContain('test credential');
    expect(first).not.toBe(second);
    expect(openIntegrationCredentials(key, 'webhook:first', first)).toBe(
      'test credential',
    );
    expect(() =>
      openIntegrationCredentials(key, 'webhook:foreign', first),
    ).toThrow();
    expect(() =>
      openIntegrationCredentials(randomBytes(32), 'webhook:first', first),
    ).toThrow();
  });
});
