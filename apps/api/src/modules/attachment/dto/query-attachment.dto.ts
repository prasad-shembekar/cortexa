import { ApiPropertyOptional } from '@nestjs/swagger';
import { StorageProvider } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class QueryAttachmentDto {
  @ApiPropertyOptional({
    enum: StorageProvider,
  })
  @IsOptional()
  @IsEnum(StorageProvider)
  storageProvider?: StorageProvider;
}
