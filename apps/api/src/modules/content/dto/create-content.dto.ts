import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContentType, Visibility } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateContentDto {
  @ApiProperty({
    example: 'NestJS Repository Pattern',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    enum: ContentType,
  })
  @IsEnum(ContentType)
  type!: ContentType;

  @ApiProperty({
    enum: Visibility,
  })
  @IsEnum(Visibility)
  visibility!: Visibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  folderId?: string;
}
