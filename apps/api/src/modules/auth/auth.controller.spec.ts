import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';

import { AuthController } from './auth.controller';
import type { AccountErasureService } from './account-erasure.service';
import type { AuthService } from './auth.service';
import type { JwtPayload } from './interfaces/jwt-payload.interface';

describe('AuthController secure refresh cookie', () => {
  const authService = {
    login: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(),
  };
  const erasure = { request: jest.fn() };

  const configService = {
    get: jest.fn((key: string) => {
      if (key === 'CORS_ORIGINS') return 'https://app.example.com';
      if (key === 'NODE_ENV') return 'production';
      return undefined;
    }),
  };

  const response = {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
  };

  let controller: AuthController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new AuthController(
      authService as unknown as AuthService,
      configService as unknown as ConfigService,
      erasure as unknown as AccountErasureService,
    );
  });

  const request = (headers: Record<string, string>) =>
    ({ headers }) as unknown as Request;

  const responseObject = () => response as unknown as Response;

  it('accepts deletion only from the configured origin and clears refresh cookies', async () => {
    const user = { sub: 'account-a' } as JwtPayload;
    const dto = { currentPassword: 'password' };
    await expect(
      controller.deleteAccount(
        user,
        request({ origin: 'https://attacker.example' }),
        responseObject(),
        dto,
      ),
    ).rejects.toThrow(UnauthorizedException);
    expect(erasure.request).not.toHaveBeenCalled();
    await expect(
      controller.deleteAccount(
        user,
        request({ origin: 'https://app.example.com' }),
        responseObject(),
        dto,
      ),
    ).resolves.toEqual({ accepted: true });
    expect(erasure.request).toHaveBeenCalledWith('account-a', 'password');
    expect(response.clearCookie).toHaveBeenCalledWith(
      'cortexa_refresh',
      expect.objectContaining({ path: '/v1/auth' }),
    );
  });

  it('sets the refresh token as an HttpOnly, secure, same-site cookie and omits it from JSON', async () => {
    authService.login.mockResolvedValue({
      accessToken: 'short-lived-access',
      refreshToken: 'long-lived-refresh',
    });

    await expect(
      controller.login(
        request({ origin: 'https://app.example.com' }),
        responseObject(),
        { email: 'user@example.com', password: 'password' },
      ),
    ).resolves.toEqual({ accessToken: 'short-lived-access' });

    expect(response.cookie).toHaveBeenCalledWith(
      'cortexa_refresh',
      'long-lived-refresh',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/v1/auth',
      }),
    );
  });

  it('rejects login requests from an untrusted origin', async () => {
    await expect(
      controller.login(
        request({ origin: 'https://attacker.example' }),
        responseObject(),
        { email: 'user@example.com', password: 'password' },
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(authService.login).not.toHaveBeenCalled();
    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('rotates the refresh cookie and returns only the new access token', async () => {
    authService.refresh.mockResolvedValue({
      accessToken: 'next-access',
      refreshToken: 'next-refresh',
    });

    await expect(
      controller.refresh(
        request({
          origin: 'https://app.example.com',
          cookie: 'other=value; cortexa_refresh=old-refresh',
        }),
        responseObject(),
      ),
    ).resolves.toEqual({ accessToken: 'next-access' });

    expect(authService.refresh).toHaveBeenCalledWith({
      refreshToken: 'old-refresh',
    });
    expect(response.cookie).toHaveBeenCalledWith(
      'cortexa_refresh',
      'next-refresh',
      expect.objectContaining({ httpOnly: true, sameSite: 'strict' }),
    );
  });

  it('clears the refresh cookie when rotation fails', async () => {
    authService.refresh.mockRejectedValue(new UnauthorizedException());

    await expect(
      controller.refresh(
        request({
          origin: 'https://app.example.com',
          cookie: 'cortexa_refresh=expired-token',
        }),
        responseObject(),
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(response.clearCookie).toHaveBeenCalledWith(
      'cortexa_refresh',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/v1/auth',
      }),
    );
  });

  it('accepts the legacy refresh cookie during the branding transition', async () => {
    authService.refresh.mockResolvedValue({
      accessToken: 'legacy-next-access',
      refreshToken: 'legacy-next-refresh',
    });

    await expect(
      controller.refresh(
        request({
          origin: 'https://app.example.com',
          cookie: 'information_os_refresh=legacy-refresh',
        }),
        responseObject(),
      ),
    ).resolves.toEqual({ accessToken: 'legacy-next-access' });

    expect(authService.refresh).toHaveBeenCalledWith({
      refreshToken: 'legacy-refresh',
    });
    expect(response.cookie).toHaveBeenCalledWith(
      'cortexa_refresh',
      'legacy-next-refresh',
      expect.objectContaining({ httpOnly: true, sameSite: 'strict' }),
    );
  });

  it('requires an Origin and refresh cookie', async () => {
    await expect(
      controller.refresh(
        request({ origin: 'https://app.example.com' }),
        responseObject(),
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(authService.refresh).not.toHaveBeenCalled();
  });
});
