import {
  BadRequestException,
  Body,
  Controller,
  Injectable,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BlockType,
  ContentType,
  type Prisma,
  Visibility,
} from '@prisma/client';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { randomUUID } from 'node:crypto';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { ContentRepository } from './content.repository';

export class CaptureDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ maxLength: 2048 })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  url?: string;

  @ApiPropertyOptional({ maxLength: 10_000 })
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  text?: string;
}

@Injectable()
export class ContentCaptureService {
  constructor(private readonly content: ContentRepository) {}

  async capture(userId: string, dto: CaptureDto) {
    const title = dto.title.trim();
    const text = dto.text?.trim();
    let url: URL | undefined;
    if (title.length < 3)
      throw new BadRequestException(
        'Enter a title with at least three characters.',
      );
    if (dto.url?.trim()) {
      try {
        url = new URL(dto.url.trim());
      } catch {
        /* Invalid URLs are rejected below. */
      }
      if (
        !url ||
        !['https:', 'http:'].includes(url.protocol) ||
        url.username ||
        url.password
      ) {
        throw new BadRequestException(
          'Enter an HTTP or HTTPS link without credentials.',
        );
      }
      url.hash = '';
    }
    if (!text && !url)
      throw new BadRequestException('Enter text or a link to capture.');
    const blocks: Omit<Prisma.ContentBlockCreateManyInput, 'contentId'>[] = [];
    if (url)
      blocks.push({
        id: randomUUID(),
        type: BlockType.BOOKMARK,
        sortOrder: 0,
        data: { text: title, url: url.href },
      });
    if (text)
      blocks.push({
        id: randomUUID(),
        type: BlockType.PARAGRAPH,
        sortOrder: blocks.length,
        data: { text },
      });
    return this.content.create(
      randomUUID(),
      userId,
      {
        title,
        description: text?.slice(0, 500) ?? url?.hostname,
        type: url ? ContentType.BOOKMARK : ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      },
      blocks,
    );
  }
}

@Controller({ path: 'content/capture', version: '1' })
@UseGuards(JwtAuthGuard)
export class ContentCaptureController {
  constructor(private readonly capture: ContentCaptureService) {}

  @Post()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  save(@CurrentUser() user: JwtPayload, @Body() dto: CaptureDto) {
    return this.capture.capture(user.sub, dto);
  }
}
