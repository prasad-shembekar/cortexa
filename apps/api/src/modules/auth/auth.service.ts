import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';

import { AuthRepository } from './auth.repository';

import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

import { AuthResponseDto } from './dto/auth-response.dto';
import { TokenResponseDto } from './dto/token-response.dto';

import { PasswordService, TokenService } from '../../common/security';
import { IdService } from '../../common/id';
import { AccountLifecycleService } from './account-lifecycle.service';
import type {
  ChangePasswordDto,
  UpdateAccountProfileDto,
} from './dto/account-profile.dto';

// Use the same bcrypt cost as active account hashes for unknown email addresses.
const DUMMY_PASSWORD_HASH =
  '$2b$12$7g/5TIoe/Iqs3hiU7kCOIOtojkNKsb9qwINMF.nVTgnPIBqHVBBbq';

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly idService: IdService,
    @Optional() private readonly accounts?: AccountLifecycleService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const existingUser = await this.repository.findUserByEmail(dto.email);

    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new BadRequestException(
        'Password must use at most 72 UTF-8 bytes.',
      );
    }
    const verification = this.accounts?.prepareRegistration(dto.email);
    const passwordHash = await this.passwordService.hash(dto.password);

    const user = await this.repository
      .createUser(
        {
          id: this.idService.generate(),
          email: dto.email,
          displayName: dto.displayName,
          passwordHash,
        },
        verification,
      )
      .catch((error: unknown) => {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === 'P2002'
        ) {
          throw new ConflictException('Email already exists');
        }

        throw error;
      });

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      createdAt: user.createdAt,
      verificationRequired: Boolean(verification),
    };
  }

  async login(dto: LoginDto, userAgent?: string): Promise<TokenResponseDto> {
    const user = await this.repository.findUserByEmail(dto.email);
    const matches = await this.passwordService.compare(
      dto.password,
      user && !user.deletedAt ? user.passwordHash : DUMMY_PASSWORD_HASH,
    );

    if (!user || user.deletedAt || !matches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.requiresEmailVerification && !user.emailVerifiedAt) {
      throw new ForbiddenException('Verify your email before signing in.');
    }
    return this.issueTokens(user.id, user.email, user.passwordHash, userAgent);
  }

  async getProfile(userId: string) {
    const profile = await this.repository.getProfile(userId);
    return {
      ...profile,
      notificationEmailAvailable: this.accounts?.isMailConfigured() ?? false,
    };
  }

  updateProfile(userId: string, dto: UpdateAccountProfileDto) {
    const {
      displayName,
      bio,
      theme,
      locale,
      timezone,
      notificationEmailEnabled,
    } = dto;
    if (notificationEmailEnabled === null)
      throw new BadRequestException('Email preference must be true or false.');
    if (
      displayName !== undefined &&
      (typeof displayName !== 'string' || displayName.trim().length < 2)
    ) {
      throw new BadRequestException(
        'Display name must contain at least two characters.',
      );
    }
    let preferences: { locale?: string; timezone?: string };
    try {
      if (locale === null || timezone === null || theme === null)
        throw new Error();
      preferences = {
        locale:
          locale === undefined ? undefined : new Intl.Locale(locale).baseName,
        timezone:
          timezone === undefined
            ? undefined
            : new Intl.DateTimeFormat('en', {
                timeZone: timezone,
              }).resolvedOptions().timeZone,
      };
    } catch {
      throw new BadRequestException('Use a valid locale and IANA time zone.');
    }
    return this.repository.updateProfile(userId, {
      displayName: displayName?.trim(),
      bio: bio?.trim() ?? (bio === null ? '' : undefined),
      notificationEmailEnabled,
      theme,
      ...preferences,
    });
  }

  async confirmPassword(userId: string, password: string) {
    const user = await this.repository.findUserById(userId);
    if (
      user.deletedAt ||
      !(await this.passwordService.compare(password, user.passwordHash))
    ) {
      throw new ForbiddenException('The current password is incorrect.');
    }
    return user;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    if (Buffer.byteLength(dto.newPassword, 'utf8') > 72) {
      throw new BadRequestException(
        'Password must use at most 72 UTF-8 bytes.',
      );
    }
    const user = await this.confirmPassword(userId, dto.currentPassword);
    const replacement = await this.passwordService.hash(dto.newPassword);
    if (
      !(await this.repository.changePassword(
        userId,
        user.passwordHash,
        replacement,
      ))
    ) {
      throw new ConflictException(
        'Account credentials changed. Sign in again.',
      );
    }
  }

  async refresh(dto: RefreshTokenDto): Promise<TokenResponseDto> {
    const payload = this.verifyRefreshToken(dto.refreshToken);

    if (!payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const refreshToken = await this.repository.findRefreshTokenByJti(
      payload.jti,
    );

    if (!refreshToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (
      refreshToken.userId !== payload.sub ||
      (payload.sid && payload.sid !== refreshToken.sessionId)
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (refreshToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const matches = await this.matchesRefreshToken(
      dto.refreshToken,
      refreshToken.tokenHash,
    );

    if (!matches) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (refreshToken.revokedAt) {
      await this.repository.revokeSessions(payload.sub, refreshToken.sessionId);
      throw new UnauthorizedException('Refresh token already used');
    }

    const tokens = this.tokenService.issueTokenPair({
      sid: refreshToken.sessionId,
      sub: refreshToken.userId,
      email: payload.email,
    });

    const rotated = await this.repository.rotateRefreshToken(refreshToken.id, {
      id: this.idService.generate(),
      jti: tokens.refreshTokenJti,
      userId: refreshToken.userId,
      sessionId: refreshToken.sessionId,
      tokenHash: this.hashRefreshToken(tokens.refreshToken),
      expiresAt: tokens.refreshTokenExpiresAt,
    });

    if (!rotated) {
      await this.repository.revokeSessions(payload.sub, refreshToken.sessionId);
      throw new UnauthorizedException('Refresh token already used');
    }

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  private async issueTokens(
    userId: string,
    email: string,
    passwordHash: string,
    userAgent?: string,
  ): Promise<TokenResponseDto> {
    const sessionId = this.idService.generate();
    const tokens = this.tokenService.issueTokenPair({
      sub: userId,
      email,
      sid: sessionId,
    });

    const refresh = await this.repository.createRefreshToken(
      {
        id: this.idService.generate(),
        jti: tokens.refreshTokenJti,
        userId,
        sessionId,
        tokenHash: this.hashRefreshToken(tokens.refreshToken),
        expiresAt: tokens.refreshTokenExpiresAt,
      },
      userAgent?.slice(0, 512),
      passwordHash,
    );
    if (!refresh)
      throw new UnauthorizedException('Credentials changed. Sign in again.');

    return {
      accessToken: tokens.accessToken,

      refreshToken: tokens.refreshToken,
    };
  }

  async logout(dto: RefreshTokenDto): Promise<void> {
    const payload = this.verifyRefreshToken(dto.refreshToken);

    if (!payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const refreshToken = await this.repository.findRefreshTokenByJti(
      payload.jti,
    );

    if (
      !refreshToken ||
      refreshToken.userId !== payload.sub ||
      (payload.sid && payload.sid !== refreshToken.sessionId)
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const matches = await this.matchesRefreshToken(
      dto.refreshToken,
      refreshToken.tokenHash,
    );

    if (!matches) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    await this.repository.revokeSessions(payload.sub, refreshToken.sessionId);
  }

  async logoutAll(userId: string): Promise<void> {
    await this.repository.revokeSessions(userId);
  }

  async listSessions(userId: string, sessionId?: string) {
    const sessions = await this.repository.listSessions(userId);
    return sessions.map((session) => ({
      ...session,
      current: session.id === sessionId,
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const result = await this.repository.revokeSessions(userId, sessionId);
    if (!result.count) throw new NotFoundException('Session not found');
  }

  private verifyRefreshToken(token: string) {
    try {
      return this.tokenService.verifyRefreshToken(token);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private hashRefreshToken(token: string) {
    return 'sha256:' + createHash('sha256').update(token).digest('hex');
  }

  private async matchesRefreshToken(token: string, storedHash: string) {
    if (!storedHash.startsWith('sha256:')) {
      return this.passwordService.compare(token, storedHash);
    }
    const expected = Buffer.from(storedHash);
    const actual = Buffer.from(this.hashRefreshToken(token));
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }
}
