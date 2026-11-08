import { IsOptional, IsString, Length } from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @Length(1, 5000)
  body!: string;

  @IsOptional()
  @IsString()
  parentCommentId?: string;
}
