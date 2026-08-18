import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class UploadAttachmentDto {
  @ApiProperty({
    example: '01KZABCDEFG123456789',
    description: 'Content ID to which the uploaded file belongs',
  })
  @IsString()
  contentId!: string;
}
