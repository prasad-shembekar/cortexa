import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class MoveContentDto {
  @ApiPropertyOptional({
    example: '01KZABCDEFG123456789',
    description: 'Destination folder id. Send null to move to root.',
  })
  @IsOptional()
  @IsString()
  folderId?: string | null;
}
