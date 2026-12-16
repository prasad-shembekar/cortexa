import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { DocumentSummaryStyle } from '@prisma/client';
import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { AskAssistantDto } from './dto/ask-assistant.dto';
import { DocumentSummaryService } from './document-summary.service';
import { KnowledgeAssistantService } from './knowledge-assistant.service';
import { KnowledgeGraphService } from './knowledge-graph.service';

class SummarizeDocumentDto {
  @IsOptional()
  @IsEnum(DocumentSummaryStyle)
  style?: DocumentSummaryStyle;
}

class QueryKnowledgeGraphDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  contentId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 220)
  entity?: string;
}

@ApiTags('Knowledge Assistant')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'assistant', version: '1' })
export class KnowledgeAssistantController {
  constructor(
    private readonly assistant: KnowledgeAssistantService,
    private readonly summaries: DocumentSummaryService,
    private readonly graph: KnowledgeGraphService,
  ) {}

  @Post('ask')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Ask a question grounded in the authenticated user knowledge base',
  })
  @ApiResponse({
    status: 200,
    description: 'Grounded answer and source citations',
  })
  ask(@CurrentUser() user: JwtPayload, @Body() dto: AskAssistantDto) {
    return this.assistant.ask(user.sub, dto.question);
  }

  @Post('summaries/:contentId')
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  summarize(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Body() dto: SummarizeDocumentDto,
  ) {
    return this.summaries.generate(
      user.sub,
      contentId,
      dto?.style ?? 'OVERVIEW',
    );
  }

  @Get('summaries/:contentId')
  @Header('Cache-Control', 'private, no-store')
  getSummary(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ) {
    return this.summaries.get(user.sub, contentId);
  }

  @Post('graph/:contentId')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  rebuildGraph(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ) {
    return this.graph.rebuild(user.sub, contentId);
  }

  @Get('graph')
  @Header('Cache-Control', 'private, no-store')
  getGraph(
    @CurrentUser() user: JwtPayload,
    @Query() query: QueryKnowledgeGraphDto,
  ) {
    return this.graph.get(user.sub, query);
  }
}
