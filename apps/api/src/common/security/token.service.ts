import { Injectable } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import { JwtService } from '@nestjs/jwt';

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

    const accessToken = this.jwtService.sign(
      {
        sub: payload.sub,

        email: payload.email,
      },
      {
        secret: this.configService.getOrThrow<string>('auth.accessTokenSecret'),

        expiresIn: this.configService.getOrThrow<string>(
          'auth.accessTokenExpiresIn',
        ) as any,
      },
    );

    const refreshToken = this.jwtService.sign(
      {
        sub: payload.sub,

        email: payload.email,

        jti: refreshTokenJti,
      },
      {
        secret: this.configService.getOrThrow<string>(
          'auth.refreshTokenSecret',
        ),

        expiresIn: this.configService.getOrThrow<string>(
          'auth.refreshTokenExpiresIn',
        ) as any,
      },
    );

    const expires = new Date();

    expires.setDate(expires.getDate() + 30);

    return {
      accessToken,

      refreshToken,

      refreshTokenJti,

      refreshTokenExpiresAt: expires,
    };
  }

  verifyAccessToken(token: string): JwtPayload {
    return this.jwtService.verify(token, {
      secret: this.configService.getOrThrow<string>('auth.accessTokenSecret'),
    });
  }

  verifyRefreshToken(token: string): JwtPayload {
    return this.jwtService.verify(token, {
      secret: this.configService.getOrThrow<string>('auth.refreshTokenSecret'),
    });
  }
}
