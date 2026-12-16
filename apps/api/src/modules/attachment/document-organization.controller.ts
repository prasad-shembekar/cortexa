import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { DocumentClassification } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { DocumentOrganizationService } from './document-organization.service';

class ReviewTagSuggestionDto {
  @IsIn(['ACCEPT', 'DISMISS'])
  action!: 'ACCEPT' | 'DISMISS';

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 50)
  @Matches(/^\P{Cc}+$/u)
  name?: string;
}

class CorrectClassificationDto {
  @ValidateIf(
    ({ classification }: CorrectClassificationDto) => classification !== null,
  )
  @IsEnum(DocumentClassification)
  classification!: DocumentClassification | null;
}

@UseGuards(JwtAuthGuard)
@Controller({ version: '1' })
export class DocumentOrganizationController {
  constructor(private readonly documents: DocumentOrganizationService) {}

  @Get('content/:contentId/tag-suggestions')
  suggestions(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ) {
    return this.documents.suggestions(user.sub, contentId);
  }

  @Patch('content/:contentId/tag-suggestions/:suggestionId')
  review(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('suggestionId') suggestionId: string,
    @Body() dto: ReviewTagSuggestionDto,
  ) {
    return this.documents.review(
      user.sub,
      contentId,
      suggestionId,
      dto.action,
      dto.name,
    );
  }

  @Patch('attachments/:attachmentId/classification')
  classification(
    @CurrentUser() user: JwtPayload,
    @Param('attachmentId') attachmentId: string,
    @Body() dto: CorrectClassificationDto,
  ) {
    return this.documents.classify(user.sub, attachmentId, dto.classification);
  }
}
