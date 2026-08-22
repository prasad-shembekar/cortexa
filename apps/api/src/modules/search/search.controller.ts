import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

import { SearchDto } from './dto/search.dto';
import { SearchIndexService } from './search-index.service';
import { SearchService } from './search.service';

@ApiTags('Search')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'search',
  version: '1',
})
export class SearchController {
  constructor(
    private readonly searchService: SearchService,
    private readonly searchIndexService: SearchIndexService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Search information',
  })
  @ApiResponse({
    status: 200,
    description: 'Search results',
  })
  search(@CurrentUser() user: JwtPayload, @Query() query: SearchDto) {
    return this.searchService.search(user.sub, query);
  }

  @Post('reindex')
  @ApiOperation({
    summary: 'Rebuild search index',
  })
  @ApiResponse({
    status: 200,
    description: 'Search index rebuilt successfully',
  })
  async reindex() {
    await this.searchIndexService.reindexAll();

    return {
      message: 'Search index rebuilt successfully',
    };
  }
}
