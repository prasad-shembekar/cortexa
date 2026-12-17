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
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { ResearchWorkflowService } from './research-workflow.service';

class StartResearchDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 1500)
  @Matches(/^(?:[\P{Cc}\n\t])+$/u)
  question!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @Length(2, 180, { each: true })
  @Matches(/^(?:[\P{Cc}\t])+$/u, { each: true })
  focuses?: string[];
}

@UseGuards(JwtAuthGuard)
@Controller({ path: 'assistant/research', version: '1' })
export class ResearchWorkflowController {
  constructor(private readonly research: ResearchWorkflowService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: JwtPayload) {
    return this.research.list(user.sub);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  detail(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.research.detail(user.sub, id);
  }

  @Post()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  create(@CurrentUser() user: JwtPayload, @Body() dto: StartResearchDto) {
    return this.research.create(user.sub, dto.question, [
      ...new Set(
        dto.focuses
          ?.map((focus) => focus.trim())
          .filter((focus) => focus.length >= 2) ?? [],
      ),
    ]);
  }

  @Post(':id/approve')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  approve(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.research.approve(user.sub, id);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.research.cancel(user.sub, id);
  }
}
