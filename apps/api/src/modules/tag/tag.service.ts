import { Injectable } from '@nestjs/common';
import { IdService } from '../../common/id';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { TagRepository } from './tag.repository';

@Injectable()
export class TagService {
  constructor(
    private readonly repository: TagRepository,
    private readonly idService: IdService,
  ) {}

  create(userId: string, dto: CreateTagDto) {
    return this.repository.create(userId, this.idService.generate(), dto);
  }

  findAll(userId: string) {
    return this.repository.findManyForUser(userId);
  }

  update(userId: string, id: string, dto: UpdateTagDto) {
    return this.repository.update(userId, id, dto);
  }

  remove(userId: string, id: string) {
    return this.repository.remove(userId, id);
  }

  findForContent(userId: string, contentId: string) {
    return this.repository.findForContent(userId, contentId);
  }

  assignToContent(userId: string, contentId: string, tagId: string) {
    return this.repository.assignToContent(userId, contentId, tagId);
  }

  removeFromContent(userId: string, contentId: string, tagId: string) {
    return this.repository.removeFromContent(userId, contentId, tagId);
  }
}
