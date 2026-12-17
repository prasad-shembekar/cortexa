import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AccountActionPurpose } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';

import { AccountLifecycleService } from './account-lifecycle.service';
import { AuthAbuseGuard, AuthAbuseLimit } from './auth-abuse.guard';
import { assertAuthOrigin } from './auth-origin';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { JwtPayload } from './interfaces/jwt-payload.interface';
import { PersonalExportService } from './personal-export.service';

class EmailActionRequest {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : (value as unknown),
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

class AccountActionConfirmation {
  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  token!: string;
}

class ResetPasswordRequest extends AccountActionConfirmation {
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}

@Controller({ path: 'auth', version: '1' })
@Throttle({ default: { limit: 6, ttl: 60_000 } })
export class AccountLifecycleController {
  constructor(
    private readonly accounts: AccountLifecycleService,
    private readonly config: ConfigService,
    private readonly exports: PersonalExportService,
  ) {}

  @Get('export')
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  async exportWorkspace(@CurrentUser() user: JwtPayload) {
    const bytes = await this.exports.export(user.sub);
    return new StreamableFile(bytes, {
      type: 'application/json; charset=utf-8',
      disposition: 'attachment; filename="cortexa-personal-workspace.json"',
    });
  }

  @Post('verification/resend')
  @UseGuards(AuthAbuseGuard)
  @AuthAbuseLimit('mail')
  @HttpCode(202)
  resend(@Req() request: Request, @Body() dto: EmailActionRequest) {
    assertAuthOrigin(request, this.config);
    return this.accounts.requestAction(
      dto.email,
      AccountActionPurpose.VERIFY_EMAIL,
    );
  }

  @Post('verification/confirm')
  @UseGuards(AuthAbuseGuard)
  @AuthAbuseLimit('confirmation')
  @HttpCode(200)
  verify(@Req() request: Request, @Body() dto: AccountActionConfirmation) {
    assertAuthOrigin(request, this.config);
    return this.accounts.verifyEmail(dto.token);
  }

  @Post('password/forgot')
  @UseGuards(AuthAbuseGuard)
  @AuthAbuseLimit('mail')
  @HttpCode(202)
  forgot(@Req() request: Request, @Body() dto: EmailActionRequest) {
    assertAuthOrigin(request, this.config);
    return this.accounts.requestAction(
      dto.email,
      AccountActionPurpose.RESET_PASSWORD,
    );
  }

  @Post('password/reset')
  @UseGuards(AuthAbuseGuard)
  @AuthAbuseLimit('confirmation')
  @HttpCode(200)
  reset(@Req() request: Request, @Body() dto: ResetPasswordRequest) {
    assertAuthOrigin(request, this.config);
    return this.accounts.resetPassword(dto.token, dto.password);
  }
}
