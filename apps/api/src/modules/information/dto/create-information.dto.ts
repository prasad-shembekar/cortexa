import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { InformationType } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';

export class CreateInformationDto {
  @ApiProperty({
    example: 'Prisma 7 Notes',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiProperty({
    example: 'Learning Information OS',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    example: 'Today I learned Prisma 7.',
  })
  @IsString()
  @MinLength(1)
  content!: string;

  @ApiProperty({
    example: InformationType.NOTE,
    enum: InformationType,
  })
  @IsEnum(InformationType)
  type!: InformationType;
}
