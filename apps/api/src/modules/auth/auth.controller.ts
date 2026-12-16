import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { AuthService } from './auth.service';
import { AuthAbuseGuard, AuthAbuseLimit } from './auth-abuse.guard';
import { AccountErasureService } from './account-erasure.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import type { JwtPayload } from './interfaces/jwt-payload.interface';
import { assertAuthOrigin } from './auth-origin';
import {
  ChangePasswordDto,
  ConfirmPasswordDto,
  UpdateAccountProfileDto,
} from './dto/account-profile.dto';

const REFRESH_COOKIE_NAME = 'cortexa_refresh';
// Continue accepting the previous cookie name so active sessions survive the rename.
const LEGACY_REFRESH_COOKIE_NAME = 'information_os_refresh';
const DEFAULT_REFRESH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

@ApiTags('Authentication')
@Controller({
  path: 'auth',
  version: '1',
})
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
    private readonly erasure: AccountErasureService,
  ) {}

  @Post('register')
  @UseGuards(AuthAbuseGuard)
  @AuthAbuseLimit('registration')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register new user' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @UseGuards(AuthAbuseGuard)
  @AuthAbuseLimit('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Login user and establish a secure refresh session',
  })
  async login(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() dto: LoginDto,
  ): Promise<{ accessToken: string }> {
    this.assertSameOrigin(request);
    const tokens = await this.authService.login(
      dto,
      request.headers['user-agent'],
    );
    this.setRefreshCookie(response, tokens.refreshToken);
    return { accessToken: tokens.accessToken };
  }

  @Post('refresh')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate the secure refresh session' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ accessToken: string }> {
    this.assertSameOrigin(request);
    const refreshToken = this.readRefreshCookie(request);

    if (!refreshToken) {
      this.clearRefreshCookie(response);
      throw new UnauthorizedException('Refresh session is missing');
    }

    try {
      const tokens = await this.authService.refresh({ refreshToken });
      this.setRefreshCookie(response, tokens.refreshToken);
      return { accessToken: tokens.accessToken };
    } catch (error) {
      this.clearRefreshCookie(response);
      throw error;
    }
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Current authenticated user' })
  @ApiResponse({ status: 200 })
  async me(@CurrentUser() user: JwtPayload) {
    return { ...(await this.authService.getProfile(user.sub)), sub: user.sub };
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  updateProfile(
    @CurrentUser() user: JwtPayload,
    @Req() request: Request,
    @Body() dto: UpdateAccountProfileDto,
  ) {
    this.assertSameOrigin(request);
    return this.authService.updateProfile(user.sub, dto);
  }

  @Post('password/change')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async changePassword(
    @CurrentUser() user: JwtPayload,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() dto: ChangePasswordDto,
  ) {
    this.assertSameOrigin(request);
    await this.authService.changePassword(user.sub, dto);
    this.clearRefreshCookie(response);
    return { changed: true };
  }

  @Post('account/deletion')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async deleteAccount(
    @CurrentUser() user: JwtPayload,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() dto: ConfirmPasswordDto,
  ) {
    this.assertSameOrigin(request);
    await this.erasure.request(user.sub, dto.currentPassword);
    this.clearRefreshCookie(response);
    return { accepted: true };
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  listSessions(@CurrentUser() user: JwtPayload) {
    return this.authService.listSessions(user.sub, user.sid);
  }

  @Delete('sessions/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async revokeSession(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.revokeSession(user.sub, id);
    if (id === user.sid) this.clearRefreshCookie(response);
    return { success: true };
  }

  @Post('logout')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Revoke the current secure refresh session' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ success: true }> {
    this.assertSameOrigin(request);
    const refreshToken = this.readRefreshCookie(request);

    try {
      if (refreshToken) {
        await this.authService.logout({ refreshToken });
      }
    } finally {
      this.clearRefreshCookie(response);
    }

    return { success: true };
  }

  @Post('logout-all')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout from all devices' })
  async logoutAll(
    @CurrentUser() user: JwtPayload,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ success: true }> {
    this.assertSameOrigin(request);
    await this.authService.logoutAll(user.sub);
    this.clearRefreshCookie(response);
    return { success: true };
  }

  private assertSameOrigin(request: Request): void {
    assertAuthOrigin(request, this.configService);
  }

  private readRefreshCookie(request: Request): string | null {
    const cookieHeader = request.headers.cookie;

    if (!cookieHeader) {
      return null;
    }

    const cookies = cookieHeader.split(';').map((value) => value.trim());
    const cookie =
      cookies.find((value) => value.startsWith(`${REFRESH_COOKIE_NAME}=`)) ??
      cookies.find((value) =>
        value.startsWith(`${LEGACY_REFRESH_COOKIE_NAME}=`),
      );

    if (!cookie) {
      return null;
    }

    const cookieName = cookie.startsWith(`${REFRESH_COOKIE_NAME}=`)
      ? REFRESH_COOKIE_NAME
      : LEGACY_REFRESH_COOKIE_NAME;
    const value = cookie.slice(cookieName.length + 1);

    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  }

  private setRefreshCookie(response: Response, token: string): void {
    response.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'strict',
      path: '/v1/auth',
      maxAge: this.getRefreshCookieMaxAge(),
    });
  }

  private getRefreshCookieMaxAge(): number {
    const expiresIn =
      this.configService.get<string>('auth.refreshTokenExpiresIn') ?? '30d';
    const match = /^(\\d+)(s|m|h|d)$/.exec(expiresIn);

    if (!match) {
      return DEFAULT_REFRESH_COOKIE_MAX_AGE;
    }

    const units: Record<string, number> = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
    };

    return Number(match[1]) * units[match[2]];
  }

  private clearRefreshCookie(response: Response): void {
    const options = {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/v1/auth',
    };

    response.clearCookie(REFRESH_COOKIE_NAME, options);
    response.clearCookie(LEGACY_REFRESH_COOKIE_NAME, options);
  }
}
