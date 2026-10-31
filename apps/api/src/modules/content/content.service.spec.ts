import { Test, TestingModule } from '@nestjs/testing';
import { ContentType, Visibility } from '@prisma/client';

import { ContentService } from './content.service';
import { ContentRepository } from './content.repository';
import { SearchIndexService } from '../search/search-index.service';
import { IdService } from '../../common/id';

import { LoggerService } from '../../common/logger/logger.service';

import { CreateContentDto } from './dto/create-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';

describe('ContentService', () => {
  let service: ContentService;

  const contentRepository = {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    archive: jest.fn(),
    restore: jest.fn(),
    favorite: jest.fn(),
    move: jest.fn(),
    duplicate: jest.fn(),
  };

  const idService = {
    generate: jest.fn(),
  };

  const searchIndexService = {
    indexContent: jest.fn(),
    deleteContent: jest.fn(),
  };

  const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContentService,
        {
          provide: ContentRepository,
          useValue: contentRepository,
        },
        {
          provide: IdService,
          useValue: idService,
        },
        {
          provide: SearchIndexService,
          useValue: searchIndexService,
        },
        {
          provide: LoggerService,
          useValue: logger,
        },
      ],
    }).compile();

    service = module.get<ContentService>(ContentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create and index content', async () => {
      const userId = 'user-1';
      const generatedId = 'content-1';

      const dto: CreateContentDto = {
        title: 'Test Content',
        description: 'Test Description',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      };

      const content = {
        id: generatedId,
        userId,
        title: dto.title,
        description: dto.description,
      };

      idService.generate.mockReturnValue(generatedId);
      contentRepository.create.mockResolvedValue(content);

      const result = await service.create(userId, dto);

      expect(idService.generate).toHaveBeenCalledTimes(1);

      expect(contentRepository.create).toHaveBeenCalledWith(
        generatedId,
        userId,
        dto,
      );

      expect(searchIndexService.indexContent).toHaveBeenCalledWith(content);

      expect(result).toEqual(content);
    });
  });

  describe('update', () => {
    it('should update and re-index content', async () => {
      const userId = 'user-1';
      const contentId = 'content-1';

      const dto: UpdateContentDto = {
        title: 'Updated Content',
      };

      const content = {
        id: contentId,
        userId,
        title: 'Updated Content',
      };

      contentRepository.update.mockResolvedValue(content);

      const result = await service.update(userId, contentId, dto);

      expect(contentRepository.update).toHaveBeenCalledWith(
        userId,
        contentId,
        dto,
      );

      expect(searchIndexService.indexContent).toHaveBeenCalledWith(content);

      expect(result).toEqual(content);
    });
  });

  describe('remove', () => {
    it('should remove content and delete it from search index', async () => {
      const userId = 'user-1';
      const contentId = 'content-1';

      const content = {
        id: contentId,
        userId,
        deletedAt: new Date(),
      };

      contentRepository.remove.mockResolvedValue(content);

      const result = await service.remove(userId, contentId);

      expect(contentRepository.remove).toHaveBeenCalledWith(userId, contentId);

      expect(searchIndexService.deleteContent).toHaveBeenCalledWith(contentId);

      expect(result).toEqual(content);
    });
  });

  describe('archive', () => {
    it('should archive and re-index content', async () => {
      const content = {
        id: 'content-1',
        archivedAt: new Date(),
      };

      contentRepository.archive.mockResolvedValue(content);

      const result = await service.archive('user-1', 'content-1');

      expect(contentRepository.archive).toHaveBeenCalledWith(
        'user-1',
        'content-1',
      );

      expect(searchIndexService.indexContent).toHaveBeenCalledWith(content);

      expect(result).toEqual(content);
    });
  });

  describe('restore', () => {
    it('should restore and re-index content', async () => {
      const content = {
        id: 'content-1',
        archivedAt: null,
      };

      contentRepository.restore.mockResolvedValue(content);

      const result = await service.restore('user-1', 'content-1');

      expect(contentRepository.restore).toHaveBeenCalledWith(
        'user-1',
        'content-1',
      );

      expect(searchIndexService.indexContent).toHaveBeenCalledWith(content);

      expect(result).toEqual(content);
    });
  });

  describe('favorite', () => {
    it('should favorite and re-index content', async () => {
      const content = {
        id: 'content-1',
        favorite: true,
      };

      contentRepository.favorite.mockResolvedValue(content);

      const result = await service.favorite('user-1', 'content-1');

      expect(contentRepository.favorite).toHaveBeenCalledWith(
        'user-1',
        'content-1',
      );

      expect(searchIndexService.indexContent).toHaveBeenCalledWith(content);

      expect(result).toEqual(content);
    });
  });

  describe('move', () => {
    it('should move and re-index content', async () => {
      const content = {
        id: 'content-1',
        folderId: 'folder-1',
      };

      contentRepository.move.mockResolvedValue(content);

      const result = await service.move('user-1', 'content-1', 'folder-1');

      expect(contentRepository.move).toHaveBeenCalledWith(
        'user-1',
        'content-1',
        'folder-1',
      );

      expect(searchIndexService.indexContent).toHaveBeenCalledWith(content);

      expect(result).toEqual(content);
    });
  });

  describe('duplicate', () => {
    it('should duplicate and index the new content', async () => {
      const newId = 'content-2';

      const content = {
        id: newId,
        title: 'Test Content (Copy)',
      };

      idService.generate.mockReturnValue(newId);
      contentRepository.duplicate.mockResolvedValue(content);

      const result = await service.duplicate('user-1', 'content-1');

      expect(idService.generate).toHaveBeenCalledTimes(1);

      expect(contentRepository.duplicate).toHaveBeenCalledWith(
        'content-1',
        'user-1',
        newId,
      );

      expect(searchIndexService.indexContent).toHaveBeenCalledWith(content);

      expect(result).toEqual(content);
    });
  });
});
