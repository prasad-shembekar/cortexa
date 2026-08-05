import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ContentBlock } from '@prisma/client';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

import { BlockService } from './block.service';
import { CreateBlockDto } from './dto/create-block.dto';
import { MoveBlockDto } from './dto/move-block.dto';
import { ReorderBlockDto } from './dto/reorder-block.dto';
import { UpdateBlockDto } from './dto/update-block.dto';

@ApiTags('Blocks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
  path: 'blocks',
  version: '1',
})
export class BlockController {
  constructor(private readonly blockService: BlockService) {}

  @Post()
  @ApiOperation({
    summary: 'Create block',
  })
  @ApiResponse({
    status: 201,
    description: 'Block created successfully.',
  })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateBlockDto,
  ): Promise<ContentBlock> {
    return this.blockService.create(user.sub, dto);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Retrieve block by id',
  })
  @ApiParam({
    name: 'id',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Block retrieved successfully.',
  })
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<ContentBlock> {
    return this.blockService.findOne(user.sub, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update block',
  })
  @ApiParam({
    name: 'id',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Block updated successfully.',
  })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateBlockDto,
  ): Promise<ContentBlock> {
    return this.blockService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete block',
  })
  @ApiParam({
    name: 'id',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Block deleted successfully.',
  })
  delete(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<ContentBlock> {
    return this.blockService.delete(user.sub, id);
  }

  @Patch(':id/move')
  @ApiOperation({
    summary: 'Move block',
  })
  @ApiParam({
    name: 'id',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Block moved successfully.',
  })
  move(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: MoveBlockDto,
  ): Promise<ContentBlock> {
    return this.blockService.move(user.sub, id, dto);
  }

  @Patch('reorder')
  @ApiOperation({
    summary: 'Reorder blocks',
  })
  @ApiResponse({
    status: 200,
    description: 'Blocks reordered successfully.',
  })
  reorder(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ReorderBlockDto,
  ): Promise<ContentBlock[]> {
    return this.blockService.reorder(user.sub, dto);
  }

  @Post(':id/duplicate')
  @ApiOperation({
    summary: 'Duplicate block',
  })
  @ApiParam({
    name: 'id',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 201,
    description: 'Block duplicated successfully.',
  })
  duplicate(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<ContentBlock> {
    return this.blockService.duplicate(user.sub, id);
  }

  @Post(':id/collapse')
  @ApiOperation({
    summary: 'Collapse block',
  })
  @ApiParam({
    name: 'id',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Block collapsed successfully.',
  })
  collapse(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<ContentBlock> {
    return this.blockService.collapse(user.sub, id);
  }

  @Post(':id/expand')
  @ApiOperation({
    summary: 'Expand block',
  })
  @ApiParam({
    name: 'id',
    example: '01KZABCDEFG123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Block expanded successfully.',
  })
  expand(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<ContentBlock> {
    return this.blockService.expand(user.sub, id);
  }
}
