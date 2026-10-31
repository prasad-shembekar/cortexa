import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from './token.service';

describe('TokenService refresh-token expiry', () => {
  it('persists the expiry encoded in the configured refresh JWT', () => {
    const expirySeconds = 1_900_000_000;
    const jwtService = {
      sign: jest
        .fn()
        .mockReturnValueOnce('access-token')
        .mockReturnValueOnce('refresh-token'),
      decode: jest.fn().mockReturnValue({ exp: expirySeconds }),
    };
    const configService = {
      getOrThrow: jest.fn((key: string) => {
        const values: Record<string, string> = {
          'auth.accessTokenExpiresIn': '15m',
          'auth.refreshTokenExpiresIn': '7d',
          'auth.accessTokenSecret': 'access-secret',
          'auth.refreshTokenSecret': 'refresh-secret',
        };

        return values[key];
      }),
    };

    const service = new TokenService(
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );

    const tokens = service.issueTokenPair({
      sub: 'user-a',
      email: 'user@example.com',
    });

    expect(jwtService.decode).toHaveBeenCalledWith('refresh-token');
    expect(tokens.refreshTokenExpiresAt).toEqual(
      new Date(expirySeconds * 1000),
    );
  });

  it('fails closed if the signed refresh token has no expiry claim', () => {
    const jwtService = {
      sign: jest
        .fn()
        .mockReturnValueOnce('access-token')
        .mockReturnValueOnce('refresh-token'),
      decode: jest.fn().mockReturnValue({}),
    };
    const configService = {
      getOrThrow: jest.fn((key: string) => {
        const values: Record<string, string> = {
          'auth.accessTokenExpiresIn': '15m',
          'auth.refreshTokenExpiresIn': '7d',
          'auth.accessTokenSecret': 'access-secret',
          'auth.refreshTokenSecret': 'refresh-secret',
        };

        return values[key];
      }),
    };

    const service = new TokenService(
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );

    expect(() =>
      service.issueTokenPair({ sub: 'user-a', email: 'user@example.com' }),
    ).toThrow('Unable to determine refresh token expiration');
  });
});
