import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Tag } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { TagService } from './tag.service';

@ApiTags('Tags')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'tags', version: '1' })
export class TagController {
  constructor(private readonly tagService: TagService) {}

  @Post()
  @ApiOperation({ summary: 'Create a tag owned by the authenticated user' })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateTagDto,
  ): Promise<Tag> {
    return this.tagService.create(user.sub, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List tags owned by the authenticated user' })
  findAll(@CurrentUser() user: JwtPayload): Promise<Tag[]> {
    return this.tagService.findAll(user.sub);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a tag owned by the authenticated user' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateTagDto,
  ): Promise<Tag> {
    return this.tagService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a tag owned by the authenticated user' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<Tag> {
    return this.tagService.remove(user.sub, id);
  }
}

@ApiTags('Content Tags')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'content', version: '1' })
export class ContentTagsController {
  constructor(private readonly tagService: TagService) {}

  @Get(':contentId/tags')
  @ApiOperation({ summary: 'List tags assigned to owned content' })
  findForContent(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ): Promise<Tag[]> {
    return this.tagService.findForContent(user.sub, contentId);
  }

  @Post(':contentId/tags/:tagId')
  @ApiOperation({ summary: 'Assign an owned tag to owned content' })
  assign(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('tagId') tagId: string,
  ) {
    return this.tagService.assignToContent(user.sub, contentId, tagId);
  }

  @Delete(':contentId/tags/:tagId')
  @ApiOperation({ summary: 'Remove an owned tag from owned content' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('tagId') tagId: string,
  ) {
    return this.tagService.removeFromContent(user.sub, contentId, tagId);
  }
}
