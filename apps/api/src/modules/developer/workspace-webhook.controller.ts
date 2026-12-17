import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import type { WorkspaceActivityKind } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import {
  WEBHOOK_EVENT_KINDS,
  WorkspaceWebhookService,
} from './workspace-webhook.service';

class CreateWebhookDto {
  @ApiProperty()
  @IsString()
  @Length(1, 200)
  workspaceId!: string;

  @ApiProperty({ minLength: 2, maxLength: 80 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 80)
  @Matches(/^\P{Cc}+$/u)
  label!: string;

  @ApiProperty({ format: 'uri', maxLength: 2048 })
  @IsString()
  @Length(1, 2048)
  url!: string;

  @ApiProperty({ enum: [...WEBHOOK_EVENT_KINDS], isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(WEBHOOK_EVENT_KINDS.length)
  @ArrayUnique()
  @IsIn(WEBHOOK_EVENT_KINDS, { each: true })
  eventKinds!: WorkspaceActivityKind[];
}

@Controller({
  path: 'organizations/:organizationId/developer/webhooks',
  version: '1',
})
@UseGuards(JwtAuthGuard)
@ApiTags('Outgoing webhooks')
@ApiBearerAuth()
export class WorkspaceWebhookController {
  constructor(private readonly webhooks: WorkspaceWebhookService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List workspace webhook endpoints' })
  list(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.webhooks.list(user.sub, organizationId);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Subscribe to workspace events and return the signing secret once',
  })
  create(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateWebhookDto,
  ) {
    return this.webhooks.create(user.sub, organizationId, dto);
  }

  @Get(':id/deliveries')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List recent delivery outcomes' })
  deliveries(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
  ) {
    return this.webhooks.deliveries(user.sub, organizationId, id);
  }

  @Post(':id/deliveries/:deliveryId/replay')
  @ApiOperation({
    summary: 'Retry one failed delivery with its original delivery identifier',
  })
  replay(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
    @Param('deliveryId') deliveryId: string,
  ) {
    return this.webhooks.replay(user.sub, organizationId, id, deliveryId);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Disconnect a webhook and cancel queued deliveries',
  })
  revoke(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
  ) {
    return this.webhooks.revoke(user.sub, organizationId, id);
  }
}
