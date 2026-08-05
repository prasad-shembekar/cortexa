import { Module } from '@nestjs/common';

import { PrismaModule } from '../../database/prisma/prisma.module';

import { BlockController } from './block.controller';
import { ContentBlocksController } from './content-block.controller';
import { BlockRepository } from './block.repository';
import { BlockService } from './block.service';

@Module({
  imports: [PrismaModule],

  controllers: [BlockController, ContentBlocksController],

  providers: [BlockService, BlockRepository],

  exports: [BlockService, BlockRepository],
})
export class BlockModule {}
