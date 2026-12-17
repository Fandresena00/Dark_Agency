import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramService } from './telegram.service.js';

const userId = 'f7e39434-a412-4fe9-9e83-058aa3736e8c';
const socialMediaId = 'd960cc1e-3318-45ee-a332-55cd710762af';
const entryId = '38c63604-956e-464a-8fb6-0e61eabf56f7';

function createService() {
  const transaction = {
    $queryRaw: vi.fn(),
    telegramQueueEntry: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
  const prisma = {
    socialMedia: {
      findUnique: vi.fn().mockResolvedValue({
        restrictedAccess: false,
        addedById: userId,
        accessGrants: [],
      }),
    },
    telegramQueueEntry: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    $transaction: vi.fn(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    ),
  };
  const service = new TelegramService(
    prisma as unknown as PrismaService,
    {} as ConfigService,
    {
      registerWorker: vi.fn().mockResolvedValue(undefined),
      schedule: vi.fn().mockResolvedValue(undefined),
    } as never,
  );
  return { service, prisma, transaction };
}

describe('TelegramService queue limits', () => {
  it('rejects adding a twenty-first conversation for a user', async () => {
    const { service, transaction } = createService();
    transaction.telegramQueueEntry.count.mockResolvedValue(20);

    await expect(
      service.addQueueEntry(
        socialMediaId,
        'peer-21',
        userId,
        UserRole.CHATTEUR,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction.telegramQueueEntry.create).not.toHaveBeenCalled();
  });

  it('rejects pinning a sixth conversation', async () => {
    const { service, transaction } = createService();
    transaction.telegramQueueEntry.findUnique.mockResolvedValue({
      id: entryId,
      userId,
      isPinned: false,
    });
    transaction.telegramQueueEntry.count.mockResolvedValue(5);

    await expect(
      service.setQueueEntryPinned(entryId, userId, true),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transaction.telegramQueueEntry.update).not.toHaveBeenCalled();
  });

  it('prunes only unpinned entries whose inactivity reached thirty minutes', async () => {
    const { service, prisma } = createService();

    await service.listQueueEntries(userId, UserRole.CHATTEUR);

    expect(prisma.telegramQueueEntry.deleteMany).toHaveBeenCalledWith({
      where: {
        isPinned: false,
        lastActivityAt: { lte: expect.any(Date) },
      },
    });
  });
});
