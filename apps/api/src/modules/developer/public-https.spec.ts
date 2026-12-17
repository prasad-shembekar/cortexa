import {
  publicDestination,
  publicHttpsUrl,
  resolvePublicAddresses,
} from './public-https';

describe('public HTTPS webhook destinations', () => {
  it('limits endpoints to HTTPS domains with no URL credentials', () => {
    expect(publicHttpsUrl('https://receivers.example.com/hook').hostname).toBe(
      'receivers.example.com',
    );
    expect(() => publicHttpsUrl('http://receivers.example.com/hook')).toThrow(
      'public HTTPS',
    );
    expect(() =>
      publicHttpsUrl('https://identity:password@receivers.example.com/hook'),
    ).toThrow('public HTTPS');
    expect(() => publicHttpsUrl('https://127.0.0.1/hook')).toThrow(
      'public HTTPS',
    );
  });

  it('accepts global addresses and rejects a resolution containing a private address', async () => {
    expect(publicDestination('93.184.216.34')).toBe(true);
    expect(publicDestination('2606:2800:220:1:248:1893:25c8:1946')).toBe(true);
    expect(publicDestination('::1')).toBe(false);
    expect(publicDestination('10.20.30.40')).toBe(false);
    const publicAddress = { address: '93.184.216.34', family: 4 };
    const signal = new AbortController().signal;
    await expect(
      resolvePublicAddresses('receivers.example.com', signal, () =>
        Promise.resolve([publicAddress]),
      ),
    ).resolves.toEqual([publicAddress]);
    await expect(
      resolvePublicAddresses('receivers.example.com', signal, () =>
        Promise.resolve([publicAddress, { address: '10.20.30.40', family: 4 }]),
      ),
    ).rejects.toThrow('outside the public internet');
  });
});
