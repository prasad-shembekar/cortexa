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
    description: 'Content created successfully.',
  })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateContentDto) {
    return this.contentService.create(user.sub, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Retrieve paginated content',
  })
  @ApiResponse({
    status: 200,
    description: 'Content retrieved successfully.',
  })
  findAll(@CurrentUser() user: JwtPayload, @Query() query: QueryContentDto) {
    return this.contentService.findAll(user.sub, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Retrieve content by id',
  })
  @ApiParam({
    name: 'id',
    example: '01JABCDEFGH123456789',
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
    summary: 'Delete content',
  })
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.contentService.remove(user.sub, id);
  }
}
