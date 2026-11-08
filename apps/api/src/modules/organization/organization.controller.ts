import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { OrganizationService } from './organization.service';

@ApiTags('Organizations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({ path: 'organizations', version: '1' })
export class OrganizationController {
  constructor(private readonly organizations: OrganizationService) {}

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

  @Post(':organizationId/invitations')
  @ApiOperation({ summary: 'Create an organization invitation' })
  invite(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.organizations.invite(user.sub, organizationId, dto);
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
