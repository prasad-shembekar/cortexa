import { Module } from '@nestjs/common';
import { TagController, ContentTagsController } from './tag.controller';
import { TagRepository } from './tag.repository';
import { TagService } from './tag.service';

@Module({
  controllers: [TagController, ContentTagsController],
  providers: [TagRepository, TagService],
  exports: [TagService, TagRepository],
})
export class TagModule {}
