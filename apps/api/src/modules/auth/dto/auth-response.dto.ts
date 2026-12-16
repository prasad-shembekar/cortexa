import { ApiProperty } from '@nestjs/swagger';

export class AuthResponseDto {
  verificationRequired?: boolean;
  @ApiProperty()
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty()
  createdAt!: Date;
}
