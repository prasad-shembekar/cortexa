import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { WorkspaceApiScope } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import { workspaceContext } from '../../common/workspace/workspace-context';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { CaptureDto, ContentCaptureService } from '../content/content-capture';
import { ContentService } from '../content/content.service';
import { QueryContentDto } from '../content/dto/query-content.dto';
import { SearchDto } from '../search/dto/search.dto';
import { SearchService } from '../search/search.service';
import {
  ApiKeyActor,
  RequireWorkspaceScope,
  WorkspaceApiKeyGuard,
} from './workspace-api-key.guard';
import {
  WorkspaceApiKeyService,
  type DeveloperIdentity,
} from './workspace-api-key.service';

const KEY_LIFETIMES = [7, 30, 90, 180, 365] as const;

class NewWorkspaceKeyDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @Length(1, 200)
  workspaceId!: string;

  @ApiProperty({ minLength: 2, maxLength: 80 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 80)
  @Matches(/^\P{Cc}+$/u)
  label!: string;

  @ApiProperty({ enum: WorkspaceApiScope, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsEnum(WorkspaceApiScope, { each: true })
  scopes!: WorkspaceApiScope[];

  @ApiProperty({ enum: [...KEY_LIFETIMES] })
  @IsIn(KEY_LIFETIMES)
  lifetimeDays!: number;
}

@Controller({
  path: 'organizations/:organizationId/developer/keys',
  version: '1',
})
@ApiTags('Developer key management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class WorkspaceApiKeysController {
  constructor(private readonly keys: WorkspaceApiKeyService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List workspace API key metadata' })
  list(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.keys.list(user.sub, organizationId);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Create a scoped API key and return its secret once',
  })
  create(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: NewWorkspaceKeyDto,
  ) {
    return this.keys.create(user.sub, organizationId, dto);
  }

  @Post(':id/rotate')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Revoke a key and return its scoped replacement once',
  })
  rotate(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
  ) {
    return this.keys.rotate(user.sub, organizationId, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Revoke a workspace API key' })
  revoke(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
  ) {
    return this.keys.revoke(user.sub, organizationId, id);
  }
}

@Controller({ path: 'developer', version: '1' })
@ApiTags('Developer API')
@ApiSecurity('workspaceApiKey')
@UseGuards(WorkspaceApiKeyGuard)
export class DeveloperController {
  constructor(
    private readonly content: ContentService,
    private readonly captureService: ContentCaptureService,
    private readonly searchService: SearchService,
  ) {}

  @Get('content')
  @Header('Cache-Control', 'private, no-store')
  @RequireWorkspaceScope('CONTENT_READ')
  @ApiOperation({ summary: 'List workspace content (CONTENT_READ)' })
  list(
    @ApiKeyActor() actor: DeveloperIdentity,
    @Query() query: QueryContentDto,
  ) {
    return this.inWorkspace(actor, () =>
      this.content.findAll(actor.userId, query),
    );
  }

  @Get('content/:id')
  @Header('Cache-Control', 'private, no-store')
  @RequireWorkspaceScope('CONTENT_READ')
  @ApiOperation({
    summary: 'Read one document in the key’s workspace (CONTENT_READ)',
  })
  document(@ApiKeyActor() actor: DeveloperIdentity, @Param('id') id: string) {
    return this.inWorkspace(actor, () =>
      this.content.findOne(actor.userId, id),
    );
  }

  @Post('capture')
  @Header('Cache-Control', 'private, no-store')
  @RequireWorkspaceScope('CONTENT_WRITE')
  @ApiOperation({ summary: 'Capture a note or bookmark (CONTENT_WRITE)' })
  capture(@ApiKeyActor() actor: DeveloperIdentity, @Body() dto: CaptureDto) {
    return this.inWorkspace(actor, () =>
      this.captureService.capture(actor.userId, dto),
    );
  }

  @Get('search')
  @Header('Cache-Control', 'private, no-store')
  @RequireWorkspaceScope('SEARCH_READ')
  @ApiOperation({ summary: 'Search only the key’s workspace (SEARCH_READ)' })
  search(@ApiKeyActor() actor: DeveloperIdentity, @Query() query: SearchDto) {
    return this.inWorkspace(actor, () =>
      this.searchService.search(actor.userId, query),
    );
  }

  private inWorkspace<T>(actor: DeveloperIdentity, work: () => T) {
    return workspaceContext.run(
      {
        id: actor.workspaceId,
        userId: actor.userId,
        organizationId: actor.organizationId,
      },
      work,
    );
  }
}
