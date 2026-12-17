import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Req,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Matches } from 'class-validator';
import type { Request } from 'express';

import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { assertAuthOrigin } from './auth-origin';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { JwtPayload } from './interfaces/jwt-payload.interface';
import { PersonalArchiveService } from './personal-archive.service';

class PersonalArchiveTicket {
  @Matches(/^[a-f0-9]{64}$/)
  ticket!: string;
}

@Controller({ path: 'auth/export/archive', version: '1' })
export class PersonalArchiveController {
  constructor(
    private readonly archives: PersonalArchiveService,
    private readonly storage: CloudflareR2Service,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  status(@CurrentUser() user: JwtPayload) {
    return this.archives.status(user.sub);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @HttpCode(202)
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  request(@CurrentUser() user: JwtPayload) {
    return this.archives.request(user.sub);
  }

  @Post('ticket')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  ticket(@CurrentUser() user: JwtPayload) {
    if (!user.sid) throw new UnauthorizedException();
    return this.archives.issueTicket(user.sub, user.sid);
  }

  @Post('download')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(@Req() request: Request, @Body() dto: PersonalArchiveTicket) {
    assertAuthOrigin(request, this.config);
    const key = await this.archives.consumeTicket(dto.ticket);
    const { body, length } = await this.storage.downloadStream(key);
    return new StreamableFile(body, {
      type: 'application/gzip',
      disposition: key.startsWith('organization-archives/')
        ? 'attachment; filename="cortexa-organization.tar.gz"'
        : 'attachment; filename="cortexa-personal-workspace.tar.gz"',
      length,
    });
  }
}

@UseGuards(JwtAuthGuard)
@Controller({
  path: 'organizations/:organizationId/export/archive',
  version: '1',
})
export class OrganizationArchiveController {
  constructor(private readonly archives: PersonalArchiveService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  status(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.archives.status(user.sub, organizationId);
  }

  @Post()
  @HttpCode(202)
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  request(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.archives.request(user.sub, organizationId);
  }

  @Post('ticket')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  ticket(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    if (!user.sid) throw new UnauthorizedException();
    return this.archives.issueTicket(user.sub, user.sid, organizationId);
  }
}
