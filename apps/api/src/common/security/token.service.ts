import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { JwtSignOptions } from '@nestjs/jwt';
import { randomUUID } from 'crypto';

import { JwtPayload } from '../../modules/auth/interfaces/jwt-payload.interface';
import { TokenPair } from '../../modules/auth/interfaces/token-pair.interface';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  issueTokenPair(payload: Omit<JwtPayload, 'jti'>): TokenPair {
    const refreshTokenJti = randomUUID();

    const accessTokenExpiresIn = this.configService.getOrThrow<string>(
      'auth.accessTokenExpiresIn',
    ) as JwtSignOptions['expiresIn'];

    const refreshTokenExpiresIn = this.configService.getOrThrow<string>(
      'auth.refreshTokenExpiresIn',
    ) as JwtSignOptions['expiresIn'];

    const accessToken = this.jwtService.sign(
      {
        sub: payload.sub,
        email: payload.email,
        sid: payload.sid,
      },
      {
        secret: this.configService.getOrThrow<string>('auth.accessTokenSecret'),
        expiresIn: accessTokenExpiresIn,
      },
    );

    const refreshToken = this.jwtService.sign(
      {
        sub: payload.sub,
        email: payload.email,
        sid: payload.sid,
        jti: refreshTokenJti,
      },
      {
        secret: this.configService.getOrThrow<string>(
          'auth.refreshTokenSecret',
        ),
        expiresIn: refreshTokenExpiresIn,
      },
    );

    const decodedRefreshToken = this.jwtService.decode<{ exp?: number }>(
      refreshToken,
    );

    if (!decodedRefreshToken || typeof decodedRefreshToken.exp !== 'number') {
      throw new Error('Unable to determine refresh token expiration');
    }

    const refreshTokenExpiresAt = new Date(decodedRefreshToken.exp * 1000);

    return {
      accessToken,
      refreshToken,
      refreshTokenJti,
      refreshTokenExpiresAt,
    };
  }

  verifyAccessToken(token: string): JwtPayload {
    return this.jwtService.verify<JwtPayload>(token, {
      secret: this.configService.getOrThrow<string>('auth.accessTokenSecret'),
    });
  }

  verifyRefreshToken(token: string): JwtPayload {
    return this.jwtService.verify<JwtPayload>(token, {
      secret: this.configService.getOrThrow<string>('auth.refreshTokenSecret'),
    });
  }
}
