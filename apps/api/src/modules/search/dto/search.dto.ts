import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export enum SearchEntityType {
  CONTENT = 'CONTENT',
  FOLDER = 'FOLDER',
  ATTACHMENT = 'ATTACHMENT',
}

export class SearchDto {
  @ApiProperty({
    example: 'resume',
  })
  @IsString()
  @IsNotEmpty()
  q!: string;

  @ApiPropertyOptional({
    enum: SearchEntityType,
    example: SearchEntityType.ATTACHMENT,
  })
  @IsOptional()
  @IsEnum(SearchEntityType)
  type?: SearchEntityType;

  @ApiPropertyOptional({
    example: 1,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page = 1;

  @ApiPropertyOptional({
    example: 10,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit = 10;
}
