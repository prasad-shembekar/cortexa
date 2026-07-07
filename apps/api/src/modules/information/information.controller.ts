import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';

import { InformationService } from './information.service';
import { CreateInformationDto } from './dto/create-information.dto';
import { QueryInformationDto } from './dto/query-information.dto';
import { UpdateInformationDto } from './dto/update-information.dto';

@ApiTags('Information')
@Controller({
  path: 'information',
  version: '1',
})
export class InformationController {
  constructor(private readonly informationService: InformationService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a new information record',
  })
  @ApiResponse({
    status: 201,
    description: 'Information created successfully.',
  })
  create(@Body() createInformationDto: CreateInformationDto) {
    return this.informationService.create(createInformationDto);
  }

  @Get()
  @ApiOperation({
    summary:
      'Retrieve paginated information with search, filtering and sorting',
  })
  @ApiResponse({
    status: 200,
    description: 'Information retrieved successfully.',
  })
  findAll(@Query() query: QueryInformationDto) {
    return this.informationService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Retrieve information by ID',
  })
  @ApiParam({
    name: 'id',
    description: 'Information ID',
    example: 'cmqxpnjgz0000houmx6w2e0an',
  })
  @ApiResponse({
    status: 200,
    description: 'Information retrieved successfully.',
  })
  @ApiResponse({
    status: 404,
    description: 'Information not found.',
  })
  findOne(@Param('id') id: string) {
    return this.informationService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update information',
  })
  @ApiParam({
    name: 'id',
    description: 'Information ID',
    example: 'cmqxpnjgz0000houmx6w2e0an',
  })
  @ApiResponse({
    status: 200,
    description: 'Information updated successfully.',
  })
  @ApiResponse({
    status: 404,
    description: 'Information not found.',
  })
  update(
    @Param('id') id: string,
    @Body() updateInformationDto: UpdateInformationDto,
  ) {
    return this.informationService.update(id, updateInformationDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete information',
  })
  @ApiParam({
    name: 'id',
    description: 'Information ID',
    example: 'cmqxpnjgz0000houmx6w2e0an',
  })
  @ApiResponse({
    status: 200,
    description: 'Information deleted successfully.',
  })
  @ApiResponse({
    status: 404,
    description: 'Information not found.',
  })
  remove(@Param('id') id: string) {
    return this.informationService.remove(id);
  }
}
