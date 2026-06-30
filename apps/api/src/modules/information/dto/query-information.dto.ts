import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { InformationStatus, InformationType } from '@prisma/client';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class QueryInformationDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Page number',
    default: 1,
  })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({
    example: 10,
    description: 'Number of records per page',
    default: 10,
  })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 10;

  @ApiPropertyOptional({
    example: 'nestjs',
    description: 'Search in title, description and content',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({
    example: 'createdAt',
    enum: ['title', 'createdAt', 'updatedAt'],
    description: 'Field used for sorting',
    default: 'createdAt',
  })
  @IsOptional()
  @IsIn(['title', 'createdAt', 'updatedAt'])
  sortBy = 'createdAt';

  @ApiPropertyOptional({
    example: 'desc',
    enum: ['asc', 'desc'],
    description: 'Sorting order',
    default: 'desc',
  })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order = 'desc';

  @ApiPropertyOptional({
    enum: InformationType,
    example: InformationType.NOTE,
    description: 'Filter by information type',
  })
  @IsOptional()
  @IsEnum(InformationType)
  type?: InformationType;

  @ApiPropertyOptional({
    enum: InformationStatus,
    example: InformationStatus.ACTIVE,
    description: 'Filter by information status',
  })
  @IsOptional()
  @IsEnum(InformationStatus)
  status?: InformationStatus;
}
