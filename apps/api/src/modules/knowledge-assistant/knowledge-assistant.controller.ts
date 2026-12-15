import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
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
import { KnowledgeAssistantService } from './knowledge-assistant.service';

@ApiTags('Knowledge Assistant')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'assistant', version: '1' })
export class KnowledgeAssistantController {
  constructor(private readonly assistant: KnowledgeAssistantService) {}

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
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  summarize(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ) {
    return this.assistant.summarize(user.sub, contentId);
  }
}
