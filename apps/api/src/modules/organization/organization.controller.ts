import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { UpdateOrganizationMemberRoleDto } from './dto/update-member-role.dto';
import { OrganizationService } from './organization.service';
import { AuthService } from '../auth/auth.service';
import { TransferOwnershipDto } from './dto/transfer-ownership.dto';
import { ConfirmPasswordDto } from '../auth/dto/account-profile.dto';
import { OrganizationErasureService } from './organization-erasure.service';

class DeleteOrganizationDto extends ConfirmPasswordDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

class OrganizationSettingsDto extends CreateOrganizationDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

class WorkspaceSettingsDto extends OrganizationSettingsDto {
  @MinLength(2)
  @MaxLength(60)
  declare name: string;

  @IsOptional()
  @IsBoolean()
  makeDefault?: boolean;
}

@ApiTags('Organizations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'organizations', version: '1' })
export class OrganizationController {
  constructor(
    private readonly organizations: OrganizationService,
    private readonly auth: AuthService,
    private readonly erasure: OrganizationErasureService,
  ) {}

  @Post(':organizationId/deletion')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestDeletion(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: DeleteOrganizationDto,
  ) {
    return this.erasure.request(
      user.sub,
      organizationId,
      dto.name,
      dto.currentPassword,
    );
  }

  @Post(':organizationId/ownership/:memberId')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Transfer ownership to an existing organization member',
  })
  async transferOwnership(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('memberId') memberId: string,
    @Body() dto: TransferOwnershipDto,
  ) {
    await this.auth.confirmPassword(user.sub, dto.currentPassword);
    return this.organizations.transferOwnership(
      user.sub,
      organizationId,
      memberId,
    );
  }

  @Post()
  @ApiOperation({ summary: 'Create an organization and its default workspace' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateOrganizationDto) {
    return this.organizations.create(user.sub, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List organizations the current user belongs to' })
  list(@CurrentUser() user: JwtPayload) {
    return this.organizations.list(user.sub);
  }

  @Patch(':organizationId/settings')
  rename(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: OrganizationSettingsDto,
  ) {
    return this.organizations.rename(
      user.sub,
      organizationId,
      dto.name,
      undefined,
      dto,
    );
  }

  @Patch(':organizationId/workspaces/:workspaceId/settings')
  renameWorkspace(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: WorkspaceSettingsDto,
  ) {
    return this.organizations.rename(
      user.sub,
      organizationId,
      dto.name,
      workspaceId,
      dto,
    );
  }

  @Post(':organizationId/workspaces')
  @ApiOperation({ summary: 'Create a workspace in an organization' })
  createWorkspace(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateWorkspaceDto,
  ) {
    return this.organizations.createWorkspace(user.sub, organizationId, dto);
  }

  @Get(':organizationId/workspaces')
  @ApiOperation({ summary: 'List organization workspaces' })
  listWorkspaces(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.organizations.listWorkspaces(user.sub, organizationId);
  }

  @Get(':organizationId/members')
  @ApiOperation({ summary: 'List organization members and roles' })
  listMembers(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.organizations.listMembers(user.sub, organizationId);
  }

  @Get(':organizationId/audit')
  @ApiOperation({
    summary: 'List organization audit events for administrators',
  })
  listAudit(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.organizations.listAudit(user.sub, organizationId, cursor);
  }

  @Post(':organizationId/invitations')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create an organization invitation' })
  invite(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.organizations.invite(user.sub, organizationId, dto);
  }

  @Get(':organizationId/invitations')
  @ApiOperation({ summary: 'List pending organization invitations' })
  listInvitations(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.organizations.listInvitations(user.sub, organizationId);
  }

  @Delete(':organizationId/invitations/:invitationId')
  @ApiOperation({ summary: 'Revoke a pending organization invitation' })
  revokeInvitation(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('invitationId') invitationId: string,
  ) {
    return this.organizations.revokeInvitation(
      user.sub,
      organizationId,
      invitationId,
    );
  }

  @Patch(':organizationId/members/:memberId')
  @ApiOperation({ summary: 'Update an organization member role' })
  updateMemberRole(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateOrganizationMemberRoleDto,
  ) {
    return this.organizations.updateMemberRole(
      user.sub,
      organizationId,
      memberId,
      dto.role,
    );
  }

  @Delete(':organizationId/members/:memberId')
  @ApiOperation({ summary: 'Remove a member from an organization' })
  removeMember(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('memberId') memberId: string,
  ) {
    return this.organizations.removeMember(user.sub, organizationId, memberId);
  }

  @Post('invitations/accept')
  @ApiOperation({ summary: 'Accept an invitation for the signed-in account' })
  acceptInvitation(
    @CurrentUser() user: JwtPayload,
    @Body() dto: AcceptInvitationDto,
  ) {
    return this.organizations.acceptInvitation(user.sub, dto.token);
  }
}
