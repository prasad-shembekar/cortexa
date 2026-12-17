import { PrismaService } from '../../database/prisma/prisma.service';
import { NotificationService } from './notification.service';

describe('NotificationService tenant scoping', () => {
  const prisma = {
    notification: {
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  let service: NotificationService;
  const scope = {
    userId: 'user-a',
    OR: [
      { workspaceId: null },
      {
        workspace: {
          organization: { members: { some: { userId: 'user-a' } } },
        },
        content: { deletedAt: null },
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new NotificationService(prisma as unknown as PrismaService);
  });

  it('scopes notification lists and unread counts to the authenticated user', async () => {
    prisma.notification.findMany.mockResolvedValue([]);
    prisma.notification.count.mockResolvedValue(0);

    await service.list('user-a', {
      page: 1,
      limit: 20,
      unreadOnly: true,
    });

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ...scope, readAt: null } }),
    );
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { ...scope, readAt: null },
    });
  });

  it('marks a notification read only for its owner', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });

    await service.markRead('user-a', 'notification-b');

    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'notification-b',
          ...scope,
          readAt: null,
        },
      }),
    );
  });
});
