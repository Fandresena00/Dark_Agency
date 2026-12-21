import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramPersistenceManager } from './telegram-persistence-manager.service.js';

const socialMediaId = 'd960cc1e-3318-45ee-a332-55cd710762af';
const conversationId = '38c63604-956e-464a-8fb6-0e61eabf56f7';

function createService() {
  const tx = {
    telegramConversation: {
      upsert: vi.fn().mockResolvedValue({ id: conversationId }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    telegramMessage: { upsert: vi.fn().mockResolvedValue({ id: 'message' }) },
    telegramAccountSync: { upsert: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    $transaction: vi.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    ),
    telegramMessage: { updateMany: vi.fn() },
  };
  return {
    service: new TelegramPersistenceManager(prisma as unknown as PrismaService),
    tx,
  };
}

describe('TelegramPersistenceManager', () => {
  it('uses the conversation/message unique keys for idempotent ingestion', async () => {
    const { service, tx } = createService();

    await service.upsertMessage({
      socialMediaId,
      peerId: '12345',
      message: {
        telegramMessageId: 99,
        outgoing: false,
        text: 'bonjour',
        sentAt: new Date('2026-12-21T12:00:00.000Z'),
      },
    });

    expect(tx.telegramConversation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          socialMediaId_telegramPeerId: {
            socialMediaId,
            telegramPeerId: '12345',
          },
        },
      }),
    );
    expect(tx.telegramMessage.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          conversationId_telegramMessageId: {
            conversationId,
            telegramMessageId: 99,
          },
        },
      }),
    );
  });

  it('does not move a conversation preview backwards when catch-up is unordered', async () => {
    const { service, tx } = createService();

    await service.upsertMessage({
      socialMediaId,
      peerId: '12345',
      message: {
        telegramMessageId: 99,
        outgoing: false,
        text: 'bonjour',
        sentAt: new Date(),
      },
    });

    expect(tx.telegramConversation.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { lastTelegramMessageId: null },
            { lastTelegramMessageId: { lt: 99 } },
          ],
        }),
      }),
    );
  });
});
