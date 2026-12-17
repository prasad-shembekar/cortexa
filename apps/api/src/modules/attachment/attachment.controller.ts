import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { Attachment } from '@prisma/client';

import { FileInterceptor } from '@nestjs/platform-express';

import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

import { AttachmentService } from './attachment.service';
import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { QueryAttachmentDto } from './dto/query-attachment.dto';
import { UpdateAttachmentDto } from './dto/update-attachment.dto';
import { UploadAttachmentDto } from './dto/upload-attachment.dto';

@ApiTags('Attachments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'attachments',
  version: '1',
})
export class AttachmentController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Post()
  @ApiOperation({
    summary: 'Create attachment',
  })
  @ApiResponse({
    status: 201,
  })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateAttachmentDto,
  ): Promise<Attachment> {
    return this.attachmentService.create(user.sub, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Retrieve all attachments for authenticated user',
  })
  @ApiResponse({
    status: 200,
    description: 'Attachments retrieved successfully',
  })
  findAll(@CurrentUser() user: JwtPayload, @Query() query: QueryAttachmentDto) {
    return this.attachmentService.findAll(user.sub, query);
  }

  @Post('upload')
  @ApiOperation({
    summary: 'Upload attachment to Cloudflare R2',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'contentId'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
        contentId: {
          type: 'string',
          example: '01KZABCDEFG123456789',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Attachment uploaded successfully',
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 100 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  upload(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadAttachmentDto,
  ): Promise<Attachment> {
    return this.attachmentService.upload(user.sub, file, dto);
  }

  @Get(':id/chunks')
  @ApiOperation({
    summary: 'Retrieve extracted document chunks for an owned attachment',
  })
  findChunks(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.attachmentService.findChunks(user.sub, id);
  }

  @Get(':id/download')
  @Header('Cache-Control', 'private, no-store')
  async download(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const bytes = await this.attachmentService.download(user.sub, id);
    return new StreamableFile(bytes, {
      type: 'application/octet-stream',
      disposition: 'attachment',
    });
  }

  @Post(':id/retry')
  retry(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.attachmentService.retryProcessing(user.sub, id);
  }

  @Get(':id/visual/:variant')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async visual(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('variant') variant: string,
  ) {
    return new StreamableFile(
      await this.attachmentService.visual(user.sub, id, variant),
      { type: 'image/webp' },
    );
  }

  @Get('quota')
  quota(@CurrentUser() user: JwtPayload) {
    return this.attachmentService.quotaUsage(user.sub);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Retrieve attachment by id',
  })
  @ApiParam({
    name: 'id',
  })
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<Attachment> {
    return this.attachmentService.findOne(user.sub, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update attachment',
  })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateAttachmentDto,
  ): Promise<Attachment> {
    return this.attachmentService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete attachment',
  })
  delete(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<Attachment> {
    return this.attachmentService.delete(user.sub, id);
  }
}

@ApiTags('Attachments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'content',
  version: '1',
})
export class ContentAttachmentsController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Get(':contentId/attachments')
  @ApiOperation({
    summary: 'Retrieve content attachments',
  })
  @ApiParam({
    name: 'contentId',
  })
  findByContent(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Query() query: QueryAttachmentDto,
  ): Promise<Attachment[]> {
    return this.attachmentService.findByContent(user.sub, contentId, query);
  }
}
