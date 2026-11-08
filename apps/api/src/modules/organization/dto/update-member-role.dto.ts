import { IsIn } from 'class-validator';

export class UpdateOrganizationMemberRoleDto {
  @IsIn(['ADMIN', 'MEMBER'])
  role!: 'ADMIN' | 'MEMBER';
}
