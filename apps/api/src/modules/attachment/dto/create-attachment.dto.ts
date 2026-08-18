import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StorageProvider } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateAttachmentDto {
  @ApiProperty({
    example: '01KZABCDEFG123456789',
  })
  @IsString()
  contentId!: string;

  @ApiProperty({
    enum: StorageProvider,
    example: StorageProvider.LOCAL,
  })
  @IsEnum(StorageProvider)
  storageProvider!: StorageProvider;

  @ApiProperty({
    example: 'resume.pdf',
  })
  @IsString()
  originalFileName!: string;

  @ApiProperty({
    example: 'pdf',
  })
  @IsString()
  extension!: string;

  @ApiProperty({
    example: '/uploads/resume.pdf',
  })
  @IsString()
  path!: string;

  @ApiPropertyOptional({
    example: '/uploads/thumbnails/resume.png',
  })
  @IsOptional()
  @IsString()
  thumbnailPath?: string;

  @ApiProperty({
    example: 'application/pdf',
  })
  @IsString()
  mimeType!: string;

  @ApiProperty({
    example: 204800,
  })
  @IsInt()
  @Min(0)
  size!: number;

  @ApiPropertyOptional({
    example: 'sha256-hash',
  })
  @IsOptional()
  @IsString()
  checksum?: string;

  @ApiPropertyOptional({
    example: {
      pages: 10,
    },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
