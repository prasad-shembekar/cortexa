import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { InformationType } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateInformationDto {
  @ApiProperty({
    example: 'Prisma 7 Notes',
    description: 'Title of the information',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    example: 'Learning Information OS',
    description: 'Short description of the information',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    example: 'Today I learned Prisma 7 and built my first NestJS API.',
    description: 'Main content of the information',
  })
  @IsString()
  @MinLength(1)
  content!: string;

  @ApiProperty({
    enum: InformationType,
    example: InformationType.NOTE,
    description: 'Type of information',
  })
  @IsEnum(InformationType)
  type!: InformationType;
}
