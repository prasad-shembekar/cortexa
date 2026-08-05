import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ContentBlock } from '@prisma/client';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

import { BlockService } from './block.service';

@ApiTags('Content')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'content',
  version: '1',
})
export class ContentBlocksController {
  constructor(private readonly blockService: BlockService) {}

  @Get(':contentId/blocks')
  @ApiOperation({
    summary: 'Retrieve content blocks',
  })
  @ApiParam({
    name: 'contentId',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Content blocks retrieved successfully.',
  })
  findByContent(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ): Promise<ContentBlock[]> {
    return this.blockService.findByContent(user.sub, contentId);
  }
}
