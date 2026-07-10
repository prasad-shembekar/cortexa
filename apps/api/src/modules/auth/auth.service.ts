import { BadRequestException, Injectable } from '@nestjs/common';

import { AuthRepository } from './auth.repository';

import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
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

    const user = await this.repository.createUser({
      id: this.idService.generate(),
      email: dto.email,
      displayName: dto.displayName,
      passwordHash,
    });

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
      throw new BadRequestException('Invalid email or password');
    }

    const passwordMatches = await this.passwordService.compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatches) {
      throw new BadRequestException('Invalid email or password');
    }

    const tokens = this.tokenService.issueTokenPair({
      sub: user.id,
      email: user.email,
    });

    await this.repository.createRefreshToken({
      id: this.idService.generate(),
      userId: user.id,
      tokenHash: await this.passwordService.hash(tokens.refreshToken),
      expiresAt: tokens.refreshTokenExpiresAt,
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }
}
