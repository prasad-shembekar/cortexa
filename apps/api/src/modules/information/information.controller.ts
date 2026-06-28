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
import { InformationService } from './information.service';
import { CreateInformationDto } from './dto/create-information.dto';
import { UpdateInformationDto } from './dto/update-information.dto';
import { QueryInformationDto } from './dto/query-information.dto';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Information')
@Controller('information')
export class InformationController {
  constructor(private readonly informationService: InformationService) {}

  @ApiOperation({
    summary: 'Create Information',
  })
  @ApiResponse({
    status: 201,
    description: 'Information created successfully.',
  })
  @Post()
  create(@Body() createInformationDto: CreateInformationDto) {
    return this.informationService.create(createInformationDto);
  }

  @ApiOperation({
    summary: 'Find All Information',
  })
  @ApiResponse({
    status: 200,
    description: 'Information retrieved successfully.',
  })
  @Get()
  findAll(@Query() query: QueryInformationDto) {
    return this.informationService.findAll(query);
  }

  @ApiOperation({
    summary: 'Find Information by ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Information retrieved successfully.',
  })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.informationService.findOne(id);
  }

  @ApiOperation({
    summary: 'Update Information',
  })
  @ApiResponse({
    status: 200,
    description: 'Information updated successfully.',
  })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateInformationDto: UpdateInformationDto,
  ) {
    return this.informationService.update(id, updateInformationDto);
  }

  @ApiOperation({
    summary: 'Delete Information',
  })
  @ApiResponse({
    status: 200,
    description: 'Information deleted successfully.',
  })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.informationService.remove(id);
  }
}
