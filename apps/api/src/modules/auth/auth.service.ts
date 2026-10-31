import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { AuthRepository } from './auth.repository';

import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

import { AuthResponseDto } from './dto/auth-response.dto';
import { TokenResponseDto } from './dto/token-response.dto';

import { PasswordService, TokenService } from '../../common/security';
import { IdService } from '../../common/id';

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly idService: IdService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const existingUser = await this.repository.findUserByEmail(dto.email);

    if (existingUser) {
      throw new BadRequestException('Email already exists');
    }

    const passwordHash = await this.passwordService.hash(dto.password);

    let user;

    try {
      user = await this.repository.createUser({
        id: this.idService.generate(),
        email: dto.email,
        displayName: dto.displayName,
        passwordHash,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email already exists');
      }

      throw error;
    }

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      createdAt: user.createdAt,
    };
  }

  async login(dto: LoginDto): Promise<TokenResponseDto> {
    const user = await this.repository.findUserByEmail(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const matches = await this.passwordService.compare(
      dto.password,
      user.passwordHash,
    );

    if (!matches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokens(user.id, user.email);
  }

  async refresh(dto: RefreshTokenDto): Promise<TokenResponseDto> {
    const payload = this.tokenService.verifyRefreshToken(dto.refreshToken);

    if (!payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const refreshToken = await this.repository.findRefreshTokenByJti(
      payload.jti,
    );

    if (!refreshToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (refreshToken.userId !== payload.sub) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (refreshToken.revokedAt) {
      throw new UnauthorizedException('Refresh token revoked');
    }

    if (refreshToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const matches = await this.passwordService.compare(
      dto.refreshToken,
      refreshToken.tokenHash,
    );

    if (!matches) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const tokens = this.tokenService.issueTokenPair({
      sub: refreshToken.userId,
      email: payload.email,
    });

    const tokenHash = await this.passwordService.hash(tokens.refreshToken);
    const rotated = await this.repository.rotateRefreshToken(
      refreshToken.id,
      {
        id: this.idService.generate(),
        jti: tokens.refreshTokenJti,
        userId: refreshToken.userId,
        tokenHash,
        expiresAt: tokens.refreshTokenExpiresAt,
      },
    );

    if (!rotated) {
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
  ): Promise<TokenResponseDto> {
    const tokens = this.tokenService.issueTokenPair({
      sub: userId,
      email,
    });

    await this.repository.createRefreshToken({
      id: this.idService.generate(),

      jti: tokens.refreshTokenJti,

      userId,

      tokenHash: await this.passwordService.hash(tokens.refreshToken),

      expiresAt: tokens.refreshTokenExpiresAt,
    });

    return {
      accessToken: tokens.accessToken,

      refreshToken: tokens.refreshToken,
    };
  }

  async logout(dto: RefreshTokenDto): Promise<void> {
    const payload = this.tokenService.verifyRefreshToken(dto.refreshToken);

    if (!payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const refreshToken = await this.repository.findRefreshTokenByJti(
      payload.jti,
    );

    if (!refreshToken || refreshToken.userId !== payload.sub) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (refreshToken.revokedAt) {
      return;
    }

    const matches = await this.passwordService.compare(
      dto.refreshToken,
      refreshToken.tokenHash,
    );

    if (!matches) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    await this.repository.revokeRefreshToken(refreshToken.id);
  }

  async logoutAll(userId: string): Promise<void> {
    await this.repository.revokeAllUserRefreshTokens(userId);
  }
}
