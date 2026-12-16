import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import {
  AssistantMemoryService,
  MEMORY_RETENTION_DAYS,
} from './assistant-memory.service';

class MemoryPreferenceDto {
  @IsBoolean()
  enabled!: boolean;

  @IsIn(MEMORY_RETENTION_DAYS)
  retentionDays!: number;
}

class EditMemoryDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 512)
  @Matches(/^(?:[\P{Cc}\n\t])+$/u)
  text!: string;
}

class AddMemoryDto extends EditMemoryDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  sourceContentId?: string;
}

@UseGuards(JwtAuthGuard)
@Controller({ path: 'assistant/memory', version: '1' })
export class AssistantMemoryController {
  constructor(private readonly memory: AssistantMemoryService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: JwtPayload) {
    return this.memory.list(user.sub);
  }

  @Patch('preferences')
  preferences(
    @CurrentUser() user: JwtPayload,
    @Body() dto: MemoryPreferenceDto,
  ) {
    return this.memory.preferences(user.sub, dto);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  create(@CurrentUser() user: JwtPayload, @Body() dto: AddMemoryDto) {
    return this.memory.create(user.sub, dto.text, dto.sourceContentId);
  }

  @Patch(':id')
  edit(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: EditMemoryDto,
  ) {
    return this.memory.edit(user.sub, id, dto.text);
  }

  @Delete(':id')
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.memory.remove(user.sub, id);
  }
}
