import { AuthRepository } from './auth.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

describe('AuthRepository refresh-token rotation', () => {
  const transaction = {
    authSession: { updateMany: jest.fn() },
    user: { create: jest.fn() },
    workspace: { create: jest.fn() },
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
      async <T>(callback: (tx: typeof transaction) => Promise<T>): Promise<T> =>
        callback(transaction),
    ),
  };

  let repository: AuthRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    transaction.authSession.updateMany.mockResolvedValue({ count: 1 });
    repository = new AuthRepository(prisma as unknown as PrismaService);
  });

  it('creates a private personal workspace in the same transaction as a new user', async () => {
    const user = {
      id: 'user-new',
      email: 'new@example.com',
      displayName: 'New User',
      passwordHash: 'hash',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      timezone: 'Asia/Kolkata',
      locale: 'en-IN',
      theme: 'system',
      avatarUrl: null,
      bio: null,
      emailVerifiedAt: null,
      lastLoginAt: null,
    };
    transaction.user.create.mockResolvedValue(user);
    transaction.workspace.create.mockResolvedValue({
      id: 'personal-user-new',
    });

    await expect(
      repository.createUser({
        id: 'user-new',
        email: 'new@example.com',
        displayName: 'New User',
        passwordHash: 'hash',
      }),
    ).resolves.toBe(user);

    expect(transaction.workspace.create).toHaveBeenCalledWith({
      data: {
        id: 'personal-user-new',
        ownerUserId: 'user-new',
        name: 'Personal',
        slug: 'personal',
        isDefault: true,
      },
    });
  });

  it('consumes the current token and creates its replacement atomically', async () => {
    const anyDate = expect.any(Date) as unknown as Date;
    transaction.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    transaction.refreshToken.create.mockResolvedValue({ id: 'replacement' });

    const replacement = {
      id: 'replacement',
      jti: 'new-jti',
      userId: 'user-a',
      sessionId: 'session-a',
      tokenHash: 'hashed-token',
      expiresAt: new Date('2030-01-01T00:00:00.000Z'),
    };

    await expect(
      repository.rotateRefreshToken('current-token', replacement),
    ).resolves.toBe(true);

    expect(transaction.refreshToken.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'current-token',
        sessionId: 'session-a',
        userId: 'user-a',
        revokedAt: null,
        expiresAt: { gt: anyDate },
      },
      data: { revokedAt: anyDate },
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
        sessionId: 'session-a',
        tokenHash: 'hashed-token',
        expiresAt: new Date('2030-01-01T00:00:00.000Z'),
      }),
    ).resolves.toBe(false);

    expect(transaction.refreshToken.create).not.toHaveBeenCalled();
  });

  it('stops rotation before consuming a token if the session is revoked', async () => {
    transaction.authSession.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repository.rotateRefreshToken('current', {
        id: 'next',
        jti: 'next-jti',
        userId: 'user-a',
        sessionId: 'session-a',
        tokenHash: 'hash',
        expiresAt: new Date(),
      }),
    ).resolves.toBe(false);
    expect(transaction.refreshToken.updateMany).not.toHaveBeenCalled();
  });
});
