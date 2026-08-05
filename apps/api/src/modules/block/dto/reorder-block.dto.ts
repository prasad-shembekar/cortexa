import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsInt, IsString, Min, ValidateNested } from 'class-validator';

export class ReorderBlockItemDto {
  @ApiProperty({
    example: '01KZABCDEFG123456789',
    description: 'Block id',
  })
  @IsString()
  id!: string;

  @ApiProperty({
    example: 1,
    description: 'Block sort order',
  })
  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReorderBlockDto {
  @ApiProperty({
    type: [ReorderBlockItemDto],
    description: 'Blocks with updated sort order',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderBlockItemDto)
  blocks!: ReorderBlockItemDto[];
}
