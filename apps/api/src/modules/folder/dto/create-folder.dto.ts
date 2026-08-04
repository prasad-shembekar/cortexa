import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsHexColor, IsOptional, IsString, Length } from 'class-validator';

export class CreateFolderDto {
  @ApiProperty({
    example: 'Learning',
    description: 'Folder name',
  })
  @IsString()
  @Length(1, 100)
  name!: string;

  @ApiPropertyOptional({
    example: 'All learning resources',
  })
  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;

  @ApiPropertyOptional({
    example: '📚',
  })
  @IsOptional()
  @IsString()
  @Length(0, 20)
  icon?: string;

  @ApiPropertyOptional({
    example: '#3B82F6',
  })
  @IsOptional()
  @IsHexColor()
  color?: string;

  @ApiPropertyOptional({
    example: 'learning',
  })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  slug?: string;

  @ApiPropertyOptional({
    description: 'Parent folder id',
    example: '01KYABCDEFG1234567890',
  })
  @IsOptional()
  @IsString()
  parentFolderId?: string;
}
