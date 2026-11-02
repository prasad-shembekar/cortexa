import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { ContentService } from './content.service';

import { CreateContentDto } from './dto/create-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';
import { MoveContentDto } from './dto/move-content.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@ApiTags('Content')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'content',
  version: '1',
})
export class ContentController {
  constructor(private readonly contentService: ContentService) {}

  @Post()
  @ApiOperation({
    summary: 'Create content',
  })
  @ApiResponse({
    status: 201,
  })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateContentDto) {
    return this.contentService.create(user.sub, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Retrieve paginated content',
  })
  findAll(@CurrentUser() user: JwtPayload, @Query() query: QueryContentDto) {
    return this.contentService.findAll(user.sub, query);
  }

  @Get('trash')
  @ApiOperation({ summary: 'Retrieve soft-deleted content for the authenticated user' })
  findTrash(
    @CurrentUser() user: JwtPayload,
    @Query() query: QueryContentDto,
  ) {
    return this.contentService.findTrash(user.sub, query.page, query.limit);
  }

  @Post(':id/restore-deleted')
  @ApiOperation({ summary: 'Restore soft-deleted content' })
  restoreDeleted(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.restoreDeleted(user.sub, id);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Retrieve content by id',
  })
  @ApiParam({
    name: 'id',
  })
  findOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.findOne(user.sub, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update content',
  })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateContentDto,
  ) {
    return this.contentService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Soft delete content',
  })
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.remove(user.sub, id);
  }

  @Post(':id/archive')
  @ApiOperation({
    summary: 'Archive content',
  })
  archive(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.archive(user.sub, id);
  }

  @Post(':id/restore')
  @ApiOperation({
    summary: 'Restore archived content',
  })
  restore(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.restore(user.sub, id);
  }

  @Post(':id/favorite')
  @ApiOperation({
    summary: 'Toggle favorite',
  })
  favorite(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.favorite(user.sub, id);
  }

  @Post(':id/duplicate')
  @ApiOperation({
    summary: 'Duplicate content',
  })
  duplicate(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.duplicate(user.sub, id);
  }

  @Patch(':id/move')
  @ApiOperation({
    summary: 'Move content',
  })
  move(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: MoveContentDto,
  ) {
    return this.contentService.move(user.sub, id, dto.folderId ?? null);
  }
}
