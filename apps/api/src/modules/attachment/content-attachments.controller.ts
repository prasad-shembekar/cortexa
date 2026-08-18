import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { Attachment } from '@prisma/client';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

import { AttachmentService } from './attachment.service';
import { QueryAttachmentDto } from './dto/query-attachment.dto';

@ApiTags('Attachments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'content',
  version: '1',
})
export class ContentAttachmentsController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Get(':contentId/attachments')
  @ApiOperation({
    summary: 'Retrieve content attachments',
  })
  @ApiParam({
    name: 'contentId',
  })
  findByContent(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Query() query: QueryAttachmentDto,
  ): Promise<Attachment[]> {
    return this.attachmentService.findByContent(user.sub, contentId, query);
  }
}
