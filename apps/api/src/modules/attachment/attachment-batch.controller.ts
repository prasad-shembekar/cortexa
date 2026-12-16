import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { AttachmentBatchService } from './attachment-batch.service';

const MAX_FILE_BYTES = 100 * 1024 * 1024;

class BatchFileDto {
  @IsString()
  @Length(1, 255)
  @Matches(/^[^/\\\p{Cc}]+$/u)
  name!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_FILE_BYTES)
  size!: number;
}

class CreateBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => BatchFileDto)
  files!: BatchFileDto[];
}

@UseGuards(JwtAuthGuard)
@Controller({ path: 'content/:contentId/attachment-batches', version: '1' })
export class AttachmentBatchController {
  constructor(private readonly batches: AttachmentBatchService) {}

  @Post()
  create(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Body() dto: CreateBatchDto,
  ) {
    return this.batches.create(user.sub, contentId, dto.files);
  }

  @Get()
  list(@CurrentUser() user: JwtPayload, @Param('contentId') contentId: string) {
    return this.batches.list(user.sub, contentId);
  }

  @Post(':batchId/files/:position')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 0 },
    }),
  )
  upload(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('batchId') batchId: string,
    @Param('position', ParseIntPipe) position: number,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.batches.upload(user.sub, contentId, batchId, position, file);
  }
}
