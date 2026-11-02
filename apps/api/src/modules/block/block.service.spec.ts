import { BadRequestException } from '@nestjs/common';

import { IdService } from '../../common/id';
import { LoggerService } from '../../common/logger/logger.service';

import { BlockRepository } from './block.repository';
import { BlockService } from './block.service';

describe('BlockService hierarchy validation', () => {
  const repository = {
    findByIdForUser: jest.fn(),
    move: jest.fn(),
    update: jest.fn(),
  };
  const idService = { generate: jest.fn() };
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  let service: BlockService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new BlockService(
      repository as unknown as BlockRepository,
      idService as unknown as IdService,
      logger as unknown as LoggerService,
    );
  });

  it('rejects moving a block into itself', async () => {
    await expect(
      service.move('user-1', 'block-1', {
        parentBlockId: 'block-1',
        sortOrder: 0,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repository.move).not.toHaveBeenCalled();
  });

  it('rejects moving a block into one of its descendants', async () => {
    repository.findByIdForUser.mockResolvedValueOnce({
      id: 'child',
      parentBlockId: 'block-1',
    });

    await expect(
      service.move('user-1', 'block-1', {
        parentBlockId: 'child',
        sortOrder: 0,
      }),
    ).rejects.toThrow('Block cannot be moved into its descendant');
    expect(repository.move).not.toHaveBeenCalled();
  });

  it('allows moving a block under a non-descendant parent', async () => {
    repository.findByIdForUser.mockResolvedValueOnce({
      id: 'parent',
      parentBlockId: null,
    });
    repository.move.mockResolvedValue({
      id: 'block-1',
      parentBlockId: 'parent',
    });

    await expect(
      service.move('user-1', 'block-1', {
        parentBlockId: 'parent',
        sortOrder: 2,
      }),
    ).resolves.toEqual({ id: 'block-1', parentBlockId: 'parent' });
    expect(repository.move).toHaveBeenCalledTimes(1);
  });

  it('rejects an already cyclic hierarchy instead of looping indefinitely', async () => {
    repository.findByIdForUser
      .mockResolvedValueOnce({
        id: 'parent',
        parentBlockId: 'child',
      })
      .mockResolvedValueOnce({
        id: 'child',
        parentBlockId: 'parent',
      });

    await expect(
      service.move('user-1', 'unrelated', {
        parentBlockId: 'parent',
        sortOrder: 0,
      }),
    ).rejects.toThrow('Invalid block hierarchy detected');
    expect(repository.move).not.toHaveBeenCalled();
  });
});
