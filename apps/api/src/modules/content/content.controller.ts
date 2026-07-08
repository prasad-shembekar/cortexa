import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ContentService } from './content.service';
import { CreateContentDto } from './dto/create-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';

@ApiTags('Content')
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
  create(@Body() dto: CreateContentDto) {
    return this.contentService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Retrieve paginated content',
  })
  @ApiResponse({
    status: 200,
    description: 'Content retrieved successfully.',
  })
  findAll(@Query() query: QueryContentDto) {
    return this.contentService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Retrieve content by id',
  })
  @ApiParam({
    name: 'id',
    example: '01JABCDEFGH123456789',
  })
  findOne(@Param('id') id: string) {
    return this.contentService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update content',
  })
  update(@Param('id') id: string, @Body() dto: UpdateContentDto) {
    return this.contentService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete content',
  })
  remove(@Param('id') id: string) {
    return this.contentService.remove(id);
  }
}
