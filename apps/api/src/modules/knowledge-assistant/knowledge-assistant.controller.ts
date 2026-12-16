import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { DocumentSummaryStyle } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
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

class SummarizeDocumentDto {
  @IsOptional()
  @IsEnum(DocumentSummaryStyle)
  style?: DocumentSummaryStyle;
}

@ApiTags('Knowledge Assistant')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'assistant', version: '1' })
export class KnowledgeAssistantController {
  constructor(
    private readonly assistant: KnowledgeAssistantService,
    private readonly summaries: DocumentSummaryService,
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
}
