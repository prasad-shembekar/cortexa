import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class AskAssistantDto {
  @ApiProperty({
    example: 'What decisions did we make about the launch timeline?',
    maxLength: 4_000,
  })
  @IsString()
  @MinLength(3)
  @MaxLength(4_000)
  question!: string;
}
