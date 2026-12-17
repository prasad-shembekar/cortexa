import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { WorkspaceIntegrationProvider } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsString, Length, Matches } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { WorkspaceIntegrationService } from './workspace-integration.service';

class IntegrationTokenDto {
  @ApiProperty({ writeOnly: true, minLength: 16, maxLength: 1024 })
  @IsString()
  @Matches(/^[a-zA-Z\d_.-]{16,1024}$/u)
  token!: string;
}

class ConnectSourceDto extends IntegrationTokenDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @Length(1, 200)
  workspaceId!: string;

  @ApiProperty({ enum: WorkspaceIntegrationProvider })
  @IsEnum(WorkspaceIntegrationProvider)
  provider!: WorkspaceIntegrationProvider;

  @ApiProperty({ minLength: 2, maxLength: 80 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 80)
  @Matches(/^\P{Cc}+$/u)
  label!: string;

  @ApiProperty({ description: 'GitHub owner/repository or Notion page ID' })
  @IsString()
  @Length(1, 160)
  target!: string;
}

@Controller({
  path: 'organizations/:organizationId/developer/integrations',
  version: '1',
})
@UseGuards(JwtAuthGuard)
@ApiTags('Source integrations')
@ApiBearerAuth()
export class WorkspaceIntegrationController {
  constructor(private readonly integrations: WorkspaceIntegrationService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'List source integrations and synchronization health',
  })
  list(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.integrations.list(user.sub, organizationId);
  }

  @Post()
  @ApiOperation({ summary: 'Connect a GitHub README or Notion page' })
  connect(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: ConnectSourceDto,
  ) {
    return this.integrations.connect(user.sub, organizationId, dto);
  }

  @Post(':id/sync')
  @ApiOperation({ summary: 'Schedule a source refresh' })
  sync(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
  ) {
    return this.integrations.sync(user.sub, organizationId, id);
  }

  @Patch(':id/credentials')
  @ApiOperation({
    summary: 'Replace the stored provider token and retry synchronization',
  })
  replace(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
    @Body() dto: IntegrationTokenDto,
  ) {
    return this.integrations.replaceCredentials(
      user.sub,
      organizationId,
      id,
      dto.token,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Disconnect a source and erase its saved token' })
  disconnect(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
  ) {
    return this.integrations.disconnect(user.sub, organizationId, id);
  }
}
