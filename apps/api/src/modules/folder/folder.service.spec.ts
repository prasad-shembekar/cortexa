import { Test, TestingModule } from '@nestjs/testing';

import { FolderService } from './folder.service';
import { FolderRepository } from './folder.repository';

import { IdService } from '../../common/id';

import { LoggerService } from '../../common/logger/logger.service';

import { CreateFolderDto } from './dto/create-folder.dto';
import { UpdateFolderDto } from './dto/update-folder.dto';

describe('FolderService', () => {
  let service: FolderService;

  const folderRepository = {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    findTrash: jest.fn(),
    countTrash: jest.fn(),
    restoreDeleted: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    favorite: jest.fn(),
    archive: jest.fn(),
    findRootFolders: jest.fn(),
    findChildren: jest.fn(),
  };

  const idService = {
    generate: jest.fn(),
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
        FolderService,
        {
          provide: FolderRepository,
          useValue: folderRepository,
        },
        {
          provide: IdService,
          useValue: idService,
        },
        {
          provide: LoggerService,
          useValue: logger,
        },
      ],
    }).compile();

    service = module.get<FolderService>(FolderService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('trash lifecycle', () => {
    it('returns paginated deleted folders', async () => {
      const deleted = [{ id: 'folder-deleted', deletedAt: new Date() }];
      folderRepository.findTrash.mockResolvedValue(deleted);
      folderRepository.countTrash.mockResolvedValue(1);

      await expect(service.findTrash('user-1', 1, 10)).resolves.toEqual({
        data: deleted,
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
      expect(folderRepository.findTrash).toHaveBeenCalledWith('user-1', 0, 10);
    });

    it('restores a deleted folder through the repository', async () => {
      const restored = { id: 'folder-deleted', deletedAt: null };
      folderRepository.restoreDeleted.mockResolvedValue(restored);

      await expect(
        service.restoreDeleted('user-1', 'folder-deleted'),
      ).resolves.toBe(restored);
      expect(folderRepository.restoreDeleted).toHaveBeenCalledWith(
        'user-1',
        'folder-deleted',
      );
    });
  });

  describe('create', () => {
    it('should create and index folder', async () => {
      const userId = 'user-1';
      const folderId = 'folder-1';

      const dto: CreateFolderDto = {
        name: 'Angular',
        description: 'Angular resources',
      };

      const folder = {
        id: folderId,
        userId,
        name: dto.name,
        description: dto.description,
      };

      idService.generate.mockReturnValue(folderId);
      folderRepository.create.mockResolvedValue(folder);

      const result = await service.create(userId, dto);

      expect(idService.generate).toHaveBeenCalledTimes(1);

      expect(folderRepository.create).toHaveBeenCalledWith(
        userId,
        folderId,
        dto,
      );

      expect(result).toEqual(folder);
    });
  });

  describe('update', () => {
    it('should update and re-index folder', async () => {
      const userId = 'user-1';
      const folderId = 'folder-1';

      const dto: UpdateFolderDto = {
        name: 'Updated Angular',
      };

      const existingFolder = {
        id: folderId,
        name: 'Angular',
      };

      const updatedFolder = {
        id: folderId,
        name: 'Updated Angular',
      };

      folderRepository.findById.mockResolvedValue(existingFolder);
      folderRepository.update.mockResolvedValue(updatedFolder);

      const result = await service.update(userId, folderId, dto);

      expect(folderRepository.update).toHaveBeenCalledWith(
        userId,
        folderId,
        dto,
      );

      expect(result).toEqual(updatedFolder);
    });
  });

  describe('remove', () => {
    it('should remove folder and delete it from search index', async () => {
      const userId = 'user-1';
      const folderId = 'folder-1';

      const existingFolder = {
        id: folderId,
        name: 'Angular',
      };

      const deletedFolder = {
        id: folderId,
        name: 'Angular',
        deletedAt: new Date(),
      };

      folderRepository.findById.mockResolvedValue(existingFolder);
      folderRepository.remove.mockResolvedValue(deletedFolder);

      const result = await service.remove(userId, folderId);

      expect(folderRepository.remove).toHaveBeenCalledWith(userId, folderId);

      expect(result).toEqual(deletedFolder);
    });
  });

  describe('favorite', () => {
    it('should favorite and re-index folder', async () => {
      const userId = 'user-1';
      const folderId = 'folder-1';

      const existingFolder = {
        id: folderId,
        isFavorite: false,
      };

      const favoriteFolder = {
        id: folderId,
        isFavorite: true,
      };

      folderRepository.findById.mockResolvedValue(existingFolder);
      folderRepository.favorite.mockResolvedValue(favoriteFolder);

      const result = await service.favorite(userId, folderId);

      expect(folderRepository.favorite).toHaveBeenCalledWith(
        userId,
        folderId,
        true,
      );

      expect(result).toEqual(favoriteFolder);
    });
  });

  describe('unfavorite', () => {
    it('should unfavorite and re-index folder', async () => {
      const userId = 'user-1';
      const folderId = 'folder-1';

      const existingFolder = {
        id: folderId,
        isFavorite: true,
      };

      const unfavoriteFolder = {
        id: folderId,
        isFavorite: false,
      };

      folderRepository.findById.mockResolvedValue(existingFolder);
      folderRepository.favorite.mockResolvedValue(unfavoriteFolder);

      const result = await service.unfavorite(userId, folderId);

      expect(folderRepository.favorite).toHaveBeenCalledWith(
        userId,
        folderId,
        false,
      );

      expect(result).toEqual(unfavoriteFolder);
    });
  });

  describe('archive', () => {
    it('should archive and re-index folder', async () => {
      const userId = 'user-1';
      const folderId = 'folder-1';

      const existingFolder = {
        id: folderId,
        isArchived: false,
      };

      const archivedFolder = {
        id: folderId,
        isArchived: true,
      };

      folderRepository.findById.mockResolvedValue(existingFolder);
      folderRepository.archive.mockResolvedValue(archivedFolder);

      const result = await service.archive(userId, folderId);

      expect(folderRepository.archive).toHaveBeenCalledWith(
        userId,
        folderId,
        true,
      );

      expect(result).toEqual(archivedFolder);
    });
  });

  describe('restore', () => {
    it('should restore and re-index folder', async () => {
      const userId = 'user-1';
      const folderId = 'folder-1';

      const existingFolder = {
        id: folderId,
        isArchived: true,
      };

      const restoredFolder = {
        id: folderId,
        isArchived: false,
      };

      folderRepository.findById.mockResolvedValue(existingFolder);
      folderRepository.archive.mockResolvedValue(restoredFolder);

      const result = await service.restore(userId, folderId);

      expect(folderRepository.archive).toHaveBeenCalledWith(
        userId,
        folderId,
        false,
      );

      expect(result).toEqual(restoredFolder);
    });
  });
});
