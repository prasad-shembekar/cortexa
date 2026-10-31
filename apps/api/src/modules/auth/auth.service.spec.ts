import { UnauthorizedException } from '@nestjs/common';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { PasswordService, TokenService } from '../../common/security';
import { IdService } from '../../common/id';

describe('AuthService refresh-token rotation', () => {
  const repository = {
    findRefreshTokenByJti: jest.fn(),
    rotateRefreshToken: jest.fn(),
    createRefreshToken: jest.fn(),
    revokeRefreshToken: jest.fn(),
    revokeAllUserRefreshTokens: jest.fn(),
  };
  const passwordService = {
    compare: jest.fn(),
    hash: jest.fn(),
  };
  const tokenService = {
    verifyRefreshToken: jest.fn(),
    issueTokenPair: jest.fn(),
  };
  const idService = {
    generate: jest.fn(),
  };

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      repository as unknown as AuthRepository,
      passwordService as unknown as PasswordService,
      tokenService as unknown as TokenService,
      idService as unknown as IdService,
    );

    tokenService.verifyRefreshToken.mockReturnValue({
      sub: 'user-a',
      email: 'user@example.com',
      jti: 'old-jti',
    });
    repository.findRefreshTokenByJti.mockResolvedValue({
      id: 'old-token-id',
      userId: 'user-a',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      tokenHash: 'old-hash',
    });
    passwordService.compare.mockResolvedValue(true);
    passwordService.hash.mockResolvedValue('new-hash');
    tokenService.issueTokenPair.mockReturnValue({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      refreshTokenJti: 'new-jti',
      refreshTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    idService.generate.mockReturnValue('new-token-id');
  });

  it('rotates a valid refresh token and returns the replacement pair', async () => {
    repository.rotateRefreshToken.mockResolvedValue(true);

    await expect(
      service.refresh({ refreshToken: 'old-refresh' }),
    ).resolves.toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });

    expect(repository.rotateRefreshToken).toHaveBeenCalledWith(
      'old-token-id',
      expect.objectContaining({
        id: 'new-token-id',
        jti: 'new-jti',
        userId: 'user-a',
        tokenHash: 'new-hash',
      }),
    );
  });

  it('rejects a refresh token already consumed by a concurrent request', async () => {
    repository.rotateRefreshToken.mockResolvedValue(false);

    await expect(
      service.refresh({ refreshToken: 'old-refresh' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(repository.rotateRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('rejects a token whose signed subject does not match the stored owner', async () => {
    tokenService.verifyRefreshToken.mockReturnValue({
      sub: 'user-b',
      email: 'user@example.com',
      jti: 'old-jti',
    });

    await expect(
      service.refresh({ refreshToken: 'old-refresh' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(passwordService.compare).not.toHaveBeenCalled();
    expect(repository.rotateRefreshToken).not.toHaveBeenCalled();
  });
});
