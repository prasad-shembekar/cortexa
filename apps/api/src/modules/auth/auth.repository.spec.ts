import { AuthRepository } from './auth.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

describe('AuthRepository refresh-token rotation', () => {
  const transaction = {
    refreshToken: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };

  const prisma = {
    refreshToken: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(
      async (callback: (tx: typeof transaction) => Promise<boolean>) =>
        callback(transaction),
    ),
  };

  let repository: AuthRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repository = new AuthRepository(prisma as unknown as PrismaService);
  });

  it('consumes the current token and creates its replacement atomically', async () => {
    transaction.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    transaction.refreshToken.create.mockResolvedValue({ id: 'replacement' });

    const replacement = {
      id: 'replacement',
      jti: 'new-jti',
      userId: 'user-a',
      tokenHash: 'hashed-token',
      expiresAt: new Date('2030-01-01T00:00:00.000Z'),
    };

    await expect(
      repository.rotateRefreshToken('current-token', replacement),
    ).resolves.toBe(true);

    expect(transaction.refreshToken.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'current-token',
        revokedAt: null,
        expiresAt: { gt: expect.any(Date) },
      },
      data: { revokedAt: expect.any(Date) },
    });
    expect(transaction.refreshToken.create).toHaveBeenCalledWith({
      data: replacement,
    });
  });

  it('does not issue a replacement when another request already consumed the token', async () => {
    transaction.refreshToken.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      repository.rotateRefreshToken('already-used', {
        id: 'replacement',
        jti: 'new-jti',
        userId: 'user-a',
        tokenHash: 'hashed-token',
        expiresAt: new Date('2030-01-01T00:00:00.000Z'),
      }),
    ).resolves.toBe(false);

    expect(transaction.refreshToken.create).not.toHaveBeenCalled();
  });
});
