import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface TelegramMessageProjection {
  socialMediaId: string;
  peerId: string;
  conversation?: {
    title?: string | null;
    username?: string | null;
    kind?: 'USER' | 'GROUP' | 'CHANNEL' | 'UNKNOWN';
  };
  message: {
    telegramMessageId: number;
    senderTelegramId?: string | null;
    outgoing: boolean;
    text: string;
    sentAt: Date;
    editedAt?: Date | null;
    replyToTelegramMessageId?: number | null;
    mediaType?: string | null;
    mediaMimeType?: string | null;
    rawMetadata?: Prisma.InputJsonValue;
  };
}

@Injectable()
export class TelegramPersistenceManager {
  constructor(private readonly prisma: PrismaService) {}

  /** Safe for duplicate delivery from reconnect/catch-up paths. */
  async upsertMessage(input: TelegramMessageProjection) {
    return this.prisma.$transaction(async (tx) => {
      const conversation = await tx.telegramConversation.upsert({
        where: {
          socialMediaId_telegramPeerId: {
            socialMediaId: input.socialMediaId,
            telegramPeerId: input.peerId,
          },
        },
        create: {
          socialMediaId: input.socialMediaId,
          telegramPeerId: input.peerId,
          title: input.conversation?.title ?? null,
          username: input.conversation?.username ?? null,
          kind: input.conversation?.kind ?? 'UNKNOWN',
        },
        update: {
          ...(input.conversation?.title !== undefined
            ? { title: input.conversation.title }
            : {}),
          ...(input.conversation?.username !== undefined
            ? { username: input.conversation.username }
            : {}),
          ...(input.conversation?.kind !== undefined
            ? { kind: input.conversation.kind }
            : {}),
        },
      });
      const message = await tx.telegramMessage.upsert({
        where: {
          conversationId_telegramMessageId: {
            conversationId: conversation.id,
            telegramMessageId: input.message.telegramMessageId,
          },
        },
        create: { conversationId: conversation.id, ...input.message },
        update: input.message,
      });
      await tx.telegramConversation.updateMany({
        where: {
          id: conversation.id,
          OR: [
            { lastTelegramMessageId: null },
            { lastTelegramMessageId: { lt: input.message.telegramMessageId } },
          ],
        },
        data: {
          lastTelegramMessageId: input.message.telegramMessageId,
          lastMessageAt: input.message.sentAt,
        },
      });
      await tx.telegramAccountSync.upsert({
        where: { socialMediaId: input.socialMediaId },
        create: {
          socialMediaId: input.socialMediaId,
          status: 'READY',
          lastSuccessfulSyncAt: new Date(),
          lastUpdateAt: new Date(),
        },
        update: {
          status: 'READY',
          lastSuccessfulSyncAt: new Date(),
          lastUpdateAt: new Date(),
          lastError: null,
          lastErrorAt: null,
        },
      });
      return { conversation, message };
    });
  }

  async markEdited(
    socialMediaId: string,
    peerId: string,
    telegramMessageId: number,
    text: string,
    editedAt: Date,
  ) {
    await this.prisma.telegramMessage.updateMany({
      where: {
        telegramMessageId,
        conversation: { socialMediaId, telegramPeerId: peerId },
      },
      data: { text, editedAt },
    });
  }

  async markDeleted(
    socialMediaId: string,
    peerId: string,
    telegramMessageIds: number[],
  ) {
    if (!telegramMessageIds.length) return;
    await this.prisma.telegramMessage.updateMany({
      where: {
        telegramMessageId: { in: telegramMessageIds },
        conversation: { socialMediaId, telegramPeerId: peerId },
      },
      data: { deletedAt: new Date() },
    });
  }
}
