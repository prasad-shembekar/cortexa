import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class MoveBlockDto {
  @ApiPropertyOptional({
    example: '01KZABCDEFG123456780',
    description: 'Destination parent block id. Send null to move to root.',
  })
  @IsOptional()
  @IsString()
  parentBlockId?: string | null;

  @ApiProperty({
    example: 1,
    description: 'Destination sort order',
  })
  @IsInt()
  @Min(0)
  sortOrder!: number;
}
