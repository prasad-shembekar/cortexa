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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { ContentHistoryService } from './content-history.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@ApiTags('Content collaboration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'content/:contentId', version: '1' })
export class ContentHistoryController {
  constructor(private readonly history: ContentHistoryService) {}

  @Get('comments')
  @ApiOperation({ summary: 'List comments on owned content' })
  listComments(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ) {
    return this.history.listComments(user.sub, contentId);
  }

  @Get('mention-candidates')
  @ApiOperation({
    summary: 'Find eligible teammates to mention on this content',
  })
  mentionCandidates(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Query('q') query?: string,
  ) {
    return this.history.mentionCandidates(user.sub, contentId, query);
  }

  @Post('comments')
  @ApiOperation({ summary: 'Add a comment to owned content' })
  createComment(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.history.createComment(user.sub, contentId, dto);
  }

  @Patch('comments/:commentId')
  @ApiOperation({ summary: 'Edit a comment authored by the current user' })
  updateComment(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('commentId') commentId: string,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.history.updateComment(user.sub, contentId, commentId, dto);
  }

  @Delete('comments/:commentId')
  @ApiOperation({
    summary: 'Soft-delete a comment authored by the current user',
  })
  deleteComment(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('commentId') commentId: string,
  ) {
    return this.history.deleteComment(user.sub, contentId, commentId);
  }

  @Get('versions')
  @ApiOperation({ summary: 'List content version history' })
  listVersions(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Query('before') before?: string,
    @Query('compact') compact?: string,
  ) {
    return this.history.listVersions(
      user.sub,
      contentId,
      before,
      compact === 'true',
    );
  }

  @Get('versions/:versionId/comparison')
  compareVersion(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.history.compareVersion(user.sub, contentId, versionId);
  }

  @Post('versions/:versionId/restore')
  @ApiOperation({ summary: 'Restore a previous content version' })
  restoreVersion(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.history.restoreVersion(user.sub, contentId, versionId);
  }
}
