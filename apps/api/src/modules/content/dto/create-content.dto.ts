import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BlockType, ContentType, Visibility } from '@prisma/client';
import {
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// export class FirstBlockDto {
//   @ApiProperty({
//     enum: BlockType,
//     example: BlockType.PARAGRAPH,
//   })
//   @IsEnum(BlockType)
//   type!: BlockType;

//   @ApiProperty({
//     example: {
//       text: 'Hello Information OS',
//     },
//   })
//   @IsObject()
//   data!: Record<string, unknown>;
// }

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

  // @ApiProperty({
  //   type: FirstBlockDto,
  // })
  @ValidateNested()
  // @Type(() => FirstBlockDto)
  // firstBlock!: FirstBlockDto;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  folderId?: string;
}
