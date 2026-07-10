import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { JwtPayload } from '../../modules/auth/interfaces/jwt-payload.interface';
import { TokenPair } from '../../modules/auth/interfaces/token-pair.interface';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  issueTokenPair(payload: JwtPayload): TokenPair {
    const accessToken = this.jwtService.sign(payload);

    const refreshToken = this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('auth.refreshTokenSecret'),
      expiresIn: this.configService.getOrThrow<string>(
        'auth.refreshTokenExpiresIn',
      ) as never,
    });

    return {
      accessToken,
      refreshToken,
      refreshTokenExpiresAt: this.getRefreshTokenExpiryDate(),
    };
  }

  verifyAccessToken(token: string): JwtPayload {
    return this.jwtService.verify<JwtPayload>(token);
  }

  verifyRefreshToken(token: string): JwtPayload {
    return this.jwtService.verify<JwtPayload>(token, {
      secret: this.configService.getOrThrow<string>('auth.refreshTokenSecret'),
    });
  }

  private getRefreshTokenExpiryDate(): Date {
    const date = new Date();
    date.setDate(date.getDate() + 30);

    return date;
  }
}
