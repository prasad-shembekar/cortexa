import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, Matches, MaxLength } from 'class-validator';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { BrowserPushService } from './browser-push.service';

class BrowserPushSubscriptionDto {
  @IsString()
  @MaxLength(2048)
  endpoint!: string;

  @Matches(/^[A-Za-z0-9_-]{87}$/)
  publicKey!: string;

  @Matches(/^[A-Za-z0-9_-]{22}$/)
  auth!: string;
}

function session(user: JwtPayload): string {
  if (!user.sid) throw new UnauthorizedException();
  return user.sid;
}

@UseGuards(JwtAuthGuard)
@Controller({ path: 'notifications/push', version: '1' })
export class BrowserPushController {
  constructor(private readonly push: BrowserPushService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  status(@CurrentUser() user: JwtPayload) {
    return this.push.status(user.sub, session(user));
  }

  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  subscribe(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BrowserPushSubscriptionDto,
  ) {
    return this.push.subscribe(user.sub, session(user), dto);
  }

  @Delete()
  unsubscribe(@CurrentUser() user: JwtPayload) {
    return this.push.unsubscribe(user.sub, session(user));
  }
}
