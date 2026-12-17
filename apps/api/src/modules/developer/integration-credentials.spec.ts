import { randomBytes } from 'node:crypto';
import {
  openIntegrationCredentials,
  rewrapIntegrationCredentials,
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

  it('reads during a staged rotation and rewraps a credential only once', () => {
    const before = randomBytes(32);
    const after = randomBytes(32);
    const previous = sealIntegrationCredentials(
      before,
      'integration:source',
      'fixture',
    );
    expect(
      openIntegrationCredentials(after, 'integration:source', previous, before),
    ).toBe('fixture');
    const updated = rewrapIntegrationCredentials(
      after,
      before,
      'integration:source',
      previous,
    )!;
    expect(updated).not.toBe(previous);
    expect(
      openIntegrationCredentials(after, 'integration:source', updated),
    ).toBe('fixture');
    expect(
      rewrapIntegrationCredentials(after, null, 'integration:source', updated),
    ).toBeNull();
    expect(() =>
      rewrapIntegrationCredentials(
        after,
        before,
        'integration:foreign',
        previous,
      ),
    ).toThrow();
  });
});
