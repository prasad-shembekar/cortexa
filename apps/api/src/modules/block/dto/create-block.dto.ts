import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BlockType } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateBlockDto {
  @ApiProperty({
    example: '01KZABCDEFG123456789',
    description: 'Content id that owns this block',
  })
  @IsString()
  contentId!: string;

  @ApiPropertyOptional({
    example: '01KZABCDEFG123456780',
    description: 'Parent block id',
  })
  @IsOptional()
  @IsString()
  parentBlockId?: string;

  @ApiProperty({
    enum: BlockType,
    example: BlockType.PARAGRAPH,
    description: 'Block type',
  })
  @IsEnum(BlockType)
  type!: BlockType;

  @ApiProperty({
    example: 1,
    description: 'Block sort order within the content or parent block',
  })
  @IsInt()
  @Min(0)
  sortOrder!: number;

  @ApiProperty({
    example: {
      text: 'Hello Information OS',
    },
    description: 'Block data payload',
  })
  @IsObject()
  data!: Record<string, unknown>;
}
