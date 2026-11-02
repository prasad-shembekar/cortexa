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

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

import { FolderService } from './folder.service';

import { CreateFolderDto } from './dto/create-folder.dto';
import { QueryFolderDto } from './dto/query-folder.dto';
import { UpdateFolderDto } from './dto/update-folder.dto';

@ApiTags('Folders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'folders',
  version: '1',
})
export class FolderController {
  constructor(private readonly folderService: FolderService) {}

  @Post()
  @ApiOperation({
    summary: 'Create folder',
  })
  @ApiResponse({
    status: 201,
    description: 'Folder created successfully.',
  })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateFolderDto) {
    return this.folderService.create(user.sub, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Retrieve folders',
  })
  findAll(@CurrentUser() user: JwtPayload, @Query() query: QueryFolderDto) {
    return this.folderService.findAll(user.sub, query);
  }

  @Get('tree')
  @ApiOperation({
    summary: 'Retrieve folder tree',
  })
  tree(@CurrentUser() user: JwtPayload) {
    return this.folderService.tree(user.sub);
  }

  @Get('trash')
  @ApiOperation({ summary: 'Retrieve soft-deleted folders for the authenticated user' })
  findTrash(
    @CurrentUser() user: JwtPayload,
    @Query() query: QueryFolderDto,
  ) {
    return this.folderService.findTrash(user.sub, query.page, query.limit);
  }

  @Post(':id/restore-deleted')
  @ApiOperation({ summary: 'Restore a soft-deleted folder' })
  restoreDeleted(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.folderService.restoreDeleted(user.sub, id);
  }

  @Get(':id')
  @ApiParam({
    name: 'id',
  })
  @ApiOperation({
    summary: 'Retrieve folder by id',
  })
  findOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.folderService.findOne(user.sub, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update folder',
  })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateFolderDto,
  ) {
    return this.folderService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete folder',
  })
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.folderService.remove(user.sub, id);
  }

  @Post(':id/favorite')
  @ApiOperation({
    summary: 'Mark folder as favorite',
  })
  favorite(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.folderService.favorite(user.sub, id);
  }

  @Post(':id/unfavorite')
  @ApiOperation({
    summary: 'Remove folder from favorites',
  })
  unfavorite(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.folderService.unfavorite(user.sub, id);
  }

  @Post(':id/archive')
  @ApiOperation({
    summary: 'Archive folder',
  })
  archive(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.folderService.archive(user.sub, id);
  }

  @Post(':id/restore')
  @ApiOperation({
    summary: 'Restore archived folder',
  })
  restore(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.folderService.restore(user.sub, id);
  }
}
