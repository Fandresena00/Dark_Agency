import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { TelegramClient } from 'teleproto';
import { StringSession } from 'teleproto/sessions';
import { Api } from 'teleproto/tl';
import type { Prisma } from '../generated/prisma/client.js';
import { UserRole } from '../generated/prisma/enums.js';
import { JobsService } from '../jobs/jobs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  decryptTelegramSession,
  encryptTelegramSession,
} from './telegram-session-crypto.js';

const MAX_QUEUE_ENTRIES = 20;
const MAX_PINNED_QUEUE_ENTRIES = 5;
const QUEUE_IDLE_MS = 30 * 60_000;
const QUEUE_CLEANUP_JOB = 'telegram.queue-cleanup';
const PROFILE_PHOTO_FETCH_JOB = 'telegram.profile-photo.fetch';

interface PendingLogin {
  addedById: string;
  phoneNumber: string;
  displayName?: string;
  client: TelegramClient;
  phoneCodeHash: string;
  emailCodeSent: boolean;
  expiresAt: number;
  timer: NodeJS.Timeout;
}

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly pendingLogins = new Map<string, PendingLogin>();
  private readonly clients = new Map<string, TelegramClient>();
  private readonly peers = new Map<
    string,
    Map<string, NonNullable<Parameters<TelegramClient['getMessages']>[0]>>
  >();
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit() {
    await this.jobs.registerWorker(QUEUE_CLEANUP_JOB, async () => {
      await this.pruneExpiredQueueEntries();
    });
    await this.jobs.schedule(QUEUE_CLEANUP_JOB, '* * * * *', {});
    await this.jobs.registerWorker<{ socialMediaId: string; peerId?: string }>(PROFILE_PHOTO_FETCH_JOB, async ({ socialMediaId, peerId }) => {
      const account = await this.prisma.socialMedia.findUnique({ where: { id: socialMediaId }, select: { addedBy: { select: { id: true, role: true } } } });
      if (!account) return;
      if (peerId) await this.getDialogProfilePhoto(socialMediaId, account.addedBy.id, account.addedBy.role, peerId);
      else await this.getAccountProfilePhoto(socialMediaId, account.addedBy.id, account.addedBy.role);
    });
    await this.pruneExpiredQueueEntries();
  }

  async listAccounts(userId: string, role: UserRole) {
    const isAdmin = role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
    const accounts = await this.prisma.socialMedia.findMany({
      where: {
        platform: 'TELEGRAM',
        ...(isAdmin
          ? {}
          : {
              OR: [
                { restrictedAccess: false },
                { addedById: userId },
                { accessGrants: { some: { userId } } },
              ],
            }),
      },
      select: {
        id: true,
        platform: true,
        displayName: true,
        phoneNumber: true,
        telegramUserId: true,
        modelId: true,
        model: {
          select: {
            id: true,
            name: true,
            description: true,
            languages: true,
            availability: true,
            notes: true,
          },
        },
        addedById: true,
        restrictedAccess: true,
        createdAt: true,
        updatedAt: true,
        telegramPhotoStatus: true,
        telegramPhotoContent: true,
        telegramPhotoFetchedAt: true,
        addedBy: { select: { id: true, username: true, name: true } },
        accessGrants: {
          select: {
            user: {
              select: { id: true, username: true, name: true, role: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    for (const account of accounts) {
      if (!account.telegramPhotoFetchedAt || Date.now() - account.telegramPhotoFetchedAt.getTime() > 24 * 60 * 60_000) {
        await this.prisma.socialMedia.update({ where: { id: account.id }, data: { telegramPhotoStatus: 'PENDING', telegramPhotoFetchedAt: new Date() } });
        await this.jobs.enqueue(PROFILE_PHOTO_FETCH_JOB, { socialMediaId: account.id }).catch(() => undefined);
      }
    }
    return accounts.map(({ accessGrants, telegramPhotoContent, ...account }) => ({
      ...account,
      profilePhotoUrl: account.telegramPhotoStatus === 'AVAILABLE' && telegramPhotoContent ? `/telegram/${account.id}/profile-photo` : null,
      connected: true,
      accessGrants: isAdmin
        ? accessGrants.map((grant) => grant.user)
        : undefined,
    }));
  }

  async startLogin(userId: string, phoneNumber: string, displayName?: string) {
    await this.clearPending(userId);
    const client = this.createClient(new StringSession(''));
    try {
      await client.connect();
      const { phoneCodeHash, isCodeViaApp, emailRequired, emailCodeSent } =
        await client.sendCode(this.apiCredentials(), phoneNumber);
      if (emailRequired) {
        await client.disconnect();
        throw new BadRequestException(
          'Telegram exige la configuration initiale d’une adresse e-mail. Ce parcours doit être terminé dans l’application Telegram officielle.',
        );
      }
      const timer = setTimeout(() => {
        void this.clearPending(userId);
      }, 5 * 60_000);
      timer.unref();
      this.pendingLogins.set(userId, {
        addedById: userId,
        phoneNumber,
        displayName,
        client,
        phoneCodeHash,
        emailCodeSent: Boolean(emailCodeSent),
        expiresAt: Date.now() + 5 * 60_000,
        timer,
      });
      return {
        codeSent: true,
        delivery:
          emailRequired || emailCodeSent
            ? 'email'
            : isCodeViaApp
              ? 'telegram'
              : 'sms',
        expiresInSeconds: 300,
      };
    } catch (error) {
      await client.disconnect().catch(() => undefined);
      throw this.toRequestError(error);
    }
  }

  async verifyLogin(
    userId: string,
    phoneNumber: string,
    code: string,
    emailCode?: string,
    _role?: UserRole,
  ) {
    const pending = this.getPending(userId, phoneNumber);
    if (pending.emailCodeSent && !emailCode) {
      throw new BadRequestException(
        'Saisissez le code envoyé à l’adresse e-mail de votre compte Telegram dans le champ emailCode.',
      );
    }
    try {
      const authorization = await pending.client.invoke(
        new Api.auth.SignIn({
          phoneNumber,
          phoneCodeHash: pending.phoneCodeHash,
          ...(pending.emailCodeSent
            ? {
                emailVerification: new Api.EmailVerificationCode({
                  code: emailCode!,
                }),
              }
            : { phoneCode: code }),
        }),
      );
      if (authorization instanceof Api.auth.AuthorizationSignUpRequired) {
        throw new BadRequestException(
          'Ce numéro Telegram ne possède pas encore de compte. La création de compte est désactivée.',
        );
      }
      const account = await this.saveAccount(pending, authorization.user);
      return {
        connected: true,
        socialMediaId: account.id,
        user: this.telegramUser(authorization.user),
      };
    } catch (error) {
      if (this.errorCode(error) === 'SESSION_PASSWORD_NEEDED') {
        return { connected: false, requiresPassword: true };
      }
      if (error instanceof BadRequestException) throw error;
      throw this.toRequestError(error);
    }
  }

  async verifyTwoFactor(
    userId: string,
    phoneNumber: string,
    password: string,
    _role?: UserRole,
  ) {
    const pending = this.getPending(userId, phoneNumber);
    try {
      const telegramUser = await pending.client.signInWithPassword(
        this.apiCredentials(),
        { password: async () => password, onError: async () => true },
      );
      const account = await this.saveAccount(pending, telegramUser);
      return {
        connected: true,
        socialMediaId: account.id,
        user: this.telegramUser(telegramUser),
      };
    } catch (error) {
      throw this.toRequestError(error);
    }
  }

  async getDialogs(socialMediaId: string, userId: string, role: UserRole) {
    const client = await this.getClient(socialMediaId, userId, role);
    const dialogs = await client.getDialogs({ limit: 100 });
    const local = await Promise.all(dialogs.map(async (dialog) => {
      const peerId = dialog.id?.toString() ?? '';
      if (!peerId) return null;
      return this.prisma.telegramConversation.upsert({
        where: { socialMediaId_telegramPeerId: { socialMediaId, telegramPeerId: peerId } },
        create: { socialMediaId, telegramPeerId: peerId, title: dialog.title ?? dialog.name ?? 'Conversation', username: dialog.entity && 'username' in dialog.entity ? String(dialog.entity.username ?? '') || null : null, kind: dialog.isUser ? 'USER' : dialog.isGroup ? 'GROUP' : dialog.isChannel ? 'CHANNEL' : 'UNKNOWN', lastTelegramMessageId: dialog.message?.id, lastMessageAt: dialog.message?.date ? new Date(dialog.message.date * 1000) : null },
        update: { title: dialog.title ?? dialog.name ?? 'Conversation', lastTelegramMessageId: dialog.message?.id, lastMessageAt: dialog.message?.date ? new Date(dialog.message.date * 1000) : null },
        select: { id: true, telegramPhotoStatus: true, telegramPhotoContent: true, telegramPhotoFetchedAt: true },
      });
    }));
    for (let index = 0; index < dialogs.length; index++) {
      const cached = local[index];
      if (cached && (!cached.telegramPhotoFetchedAt || Date.now() - cached.telegramPhotoFetchedAt.getTime() > 24 * 60 * 60_000)) {
        const peerId = dialogs[index]!.id?.toString() ?? '';
        await this.prisma.telegramConversation.update({ where: { id: cached.id }, data: { telegramPhotoStatus: 'PENDING', telegramPhotoFetchedAt: new Date() } });
        await this.jobs.enqueue(PROFILE_PHOTO_FETCH_JOB, { socialMediaId, peerId }).catch((error) => this.logger.warn(`Unable to queue Telegram profile photo fetch: ${error instanceof Error ? error.message : 'unknown error'}`));
      }
    }
    return dialogs.map((dialog, index) => ({
      conversationId: local[index]?.id ?? null,
      profilePhotoUrl: local[index]?.telegramPhotoStatus === 'AVAILABLE' && local[index]?.telegramPhotoContent ? `/telegram/${socialMediaId}/dialogs/${encodeURIComponent(dialog.id?.toString() ?? '')}/profile-photo` : null,
      peerId: dialog.id?.toString() ?? '',
      title: dialog.title ?? dialog.name ?? 'Conversation',
      unreadCount: dialog.unreadCount,
      isUser: dialog.isUser,
      isGroup: dialog.isGroup,
      isChannel: dialog.isChannel,
      lastMessage: dialog.message
        ? {
            id: dialog.message.id,
            text: dialog.message.message ?? '',
            date: dialog.message.date,
            outgoing: dialog.message.out,
            mediaType: this.telegramMediaType(dialog.message),
            mediaMimeType: this.telegramMediaMimeType(dialog.message),
            isNotification:
              String(dialog.message.className) === 'MessageService',
            notificationText: this.telegramNotificationText(dialog.message),
          }
        : null,
    }));
  }

  async listQueueEntries(userId: string, role: UserRole) {
    await this.pruneExpiredQueueEntries();
    const isAdmin = role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
    const accountVisibility = isAdmin
      ? {}
      : {
          OR: [
            { restrictedAccess: false },
            { addedById: userId },
            { accessGrants: { some: { userId } } },
          ],
        };
    return this.prisma.telegramQueueEntry.findMany({
      where: { socialMedia: { is: accountVisibility } },
      select: {
        id: true,
        userId: true,
        socialMediaId: true,
        peerId: true,
        isPinned: true,
        lastActivityAt: true,
        createdAt: true,
        user: { select: { id: true, username: true, name: true, role: true } },
      },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async addQueueEntry(
    socialMediaId: string,
    peerId: string,
    userId: string,
    role: UserRole,
  ) {
    await this.assertAccess(socialMediaId, userId, role);
    const normalizedPeerId = peerId.trim();
    if (!normalizedPeerId || normalizedPeerId.length > 100) {
      throw new BadRequestException('Identifiant de conversation invalide.');
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        await this.lockUserQueue(transaction, userId);
        await transaction.telegramQueueEntry.deleteMany({
          where: {
            userId,
            isPinned: false,
            lastActivityAt: { lte: this.queueExpiryCutoff() },
          },
        });

        const existing = await transaction.telegramQueueEntry.findUnique({
          where: {
            socialMediaId_peerId: {
              socialMediaId,
              peerId: normalizedPeerId,
            },
          },
        });
        if (existing) {
          if (existing.userId === userId) return existing;
          throw new ConflictException(
            'Cette conversation est déjà dans la file d’un autre utilisateur.',
          );
        }

        const count = await transaction.telegramQueueEntry.count({
          where: { userId },
        });
        if (count >= MAX_QUEUE_ENTRIES) {
          throw new ConflictException(
            `La file est limitée à ${MAX_QUEUE_ENTRIES} conversations.`,
          );
        }

        return transaction.telegramQueueEntry.create({
          data: { userId, socialMediaId, peerId: normalizedPeerId },
        });
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Cette conversation est déjà dans une file.',
        );
      }
      throw error;
    }
  }

  async setQueueEntryPinned(
    entryId: string,
    userId: string,
    isPinned: boolean,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      await this.lockUserQueue(transaction, userId);
      await transaction.telegramQueueEntry.deleteMany({
        where: {
          userId,
          isPinned: false,
          lastActivityAt: { lte: this.queueExpiryCutoff() },
        },
      });

      const entry = await transaction.telegramQueueEntry.findUnique({
        where: { id: entryId },
      });
      if (!entry || entry.userId !== userId) {
        throw new NotFoundException('Cette entrée de file est introuvable.');
      }
      if (entry.isPinned === isPinned) return entry;

      if (isPinned) {
        const pinnedCount = await transaction.telegramQueueEntry.count({
          where: { userId, isPinned: true },
        });
        if (pinnedCount >= MAX_PINNED_QUEUE_ENTRIES) {
          throw new ConflictException(
            `Vous pouvez épingler au maximum ${MAX_PINNED_QUEUE_ENTRIES} conversations.`,
          );
        }
      }

      return transaction.telegramQueueEntry.update({
        where: { id: entryId },
        data: { isPinned, lastActivityAt: new Date() },
      });
    });
  }

  async removeQueueEntry(entryId: string, userId: string) {
    const result = await this.prisma.telegramQueueEntry.deleteMany({
      where: { id: entryId, userId },
    });
    if (!result.count) {
      throw new NotFoundException('Cette entrée de file est introuvable.');
    }
    return { removed: true };
  }

  async recordQueueActivity(entryId: string, userId: string) {
    const result = await this.prisma.telegramQueueEntry.updateMany({
      where: {
        id: entryId,
        userId,
        OR: [
          { isPinned: true },
          { lastActivityAt: { gt: this.queueExpiryCutoff() } },
        ],
      },
      data: { lastActivityAt: new Date() },
    });
    return { active: result.count > 0 };
  }

  async getMessages(
    socialMediaId: string,
    userId: string,
    role: UserRole,
    peerId: string,
    requestedLimit: number,
    beforeId?: number,
  ) {
    const client = await this.getClient(socialMediaId, userId, role);
    const peer = await this.resolvePeer(socialMediaId, client, peerId);
    const messages = await client.getMessages(peer, {
      limit: Math.min(100, Math.max(1, requestedLimit)),
      offsetId: beforeId ?? 0,
    });
    await this.touchQueueActivity(userId, socialMediaId, peerId);
    return messages.map((message) => ({
      id: message.id,
      text: message.message ?? '',
      date: message.date,
      outgoing: message.out,
      mediaType: this.telegramMediaType(message),
      mediaMimeType: this.telegramMediaMimeType(message),
      isNotification: String(message.className) === 'MessageService',
      notificationText: this.telegramNotificationText(message),
      senderId: message.senderId?.toString() ?? null,
      replyToMessageId: message.replyTo?.replyToMsgId ?? null,
    }));
  }

  async getMessageMedia(
    socialMediaId: string,
    userId: string,
    role: UserRole,
    peerId: string,
    messageId: number,
  ) {
    const client = await this.getClient(socialMediaId, userId, role);
    const peer = await this.resolvePeer(socialMediaId, client, peerId);
    const [message] = await client.getMessages(peer, { ids: messageId });
    if (!message?.media) {
      throw new BadRequestException('Ce message ne contient aucun média.');
    }
    const mediaType = this.telegramMediaType(message);
    if (mediaType !== 'image' && mediaType !== 'video') {
      throw new BadRequestException(
        'Ce média Telegram n’est pas une image ou vidéo.',
      );
    }
    return {
      stream: Readable.from(client.iterDownload(message)),
      mimeType:
        this.telegramMediaMimeType(message) ??
        (mediaType === 'image' ? 'image/jpeg' : 'video/mp4'),
    };
  }

  async getDialogProfilePhoto(
    socialMediaId: string,
    userId: string,
    role: UserRole,
    peerId: string,
  ) {
    const conversation = await this.prisma.telegramConversation.findUnique({
      where: { socialMediaId_telegramPeerId: { socialMediaId, telegramPeerId: peerId } },
      select: { telegramPhotoContent: true, telegramPhotoMimeType: true, telegramPhotoFetchedAt: true },
    });
    // Cached images are refreshed at most once daily and remain available if Telegram is temporarily down.
    if (conversation?.telegramPhotoContent && conversation.telegramPhotoMimeType && conversation.telegramPhotoFetchedAt && Date.now() - conversation.telegramPhotoFetchedAt.getTime() < 24 * 60 * 60_000) {
      return { buffer: Buffer.from(conversation.telegramPhotoContent), mimeType: conversation.telegramPhotoMimeType };
    }
    try {
      const client = await this.getClient(socialMediaId, userId, role);
      const peer = await this.resolvePeer(socialMediaId, client, peerId);
      const downloaded = await client.downloadProfilePhoto(peer);
      const buffer = Buffer.isBuffer(downloaded) ? downloaded : undefined;
      if (!buffer?.length || buffer.length > 5 * 1024 * 1024) {
        await this.prisma.telegramConversation.updateMany({ where: { socialMediaId, telegramPeerId: peerId }, data: { telegramPhotoStatus: 'NOT_AVAILABLE', telegramPhotoFetchedAt: new Date() } });
        return conversation?.telegramPhotoContent && conversation.telegramPhotoMimeType ? { buffer: Buffer.from(conversation.telegramPhotoContent), mimeType: conversation.telegramPhotoMimeType } : null;
      }
      const hash = createHash('sha256').update(buffer).digest('hex');
      await this.prisma.telegramConversation.updateMany({ where: { socialMediaId, telegramPeerId: peerId }, data: { telegramPhotoContent: Uint8Array.from(buffer), telegramPhotoMimeType: 'image/jpeg', telegramPhotoHash: hash, telegramPhotoStatus: 'AVAILABLE', telegramPhotoFetchedAt: new Date() } });
      return { buffer, mimeType: 'image/jpeg' };
    } catch (error) {
      this.logger.warn(`Unable to fetch Telegram profile photo for ${socialMediaId}/${peerId}: ${error instanceof Error ? error.message : 'unknown error'}`);
      await this.prisma.telegramConversation.updateMany({ where: { socialMediaId, telegramPeerId: peerId }, data: { telegramPhotoStatus: 'FAILED', telegramPhotoFetchedAt: new Date() } });
      return conversation?.telegramPhotoContent && conversation.telegramPhotoMimeType ? { buffer: Buffer.from(conversation.telegramPhotoContent), mimeType: conversation.telegramPhotoMimeType } : null;
    }
  }

  async getAccountProfilePhoto(socialMediaId: string, userId: string, role: UserRole) {
    const account = await this.prisma.socialMedia.findUnique({ where: { id: socialMediaId }, select: { telegramPhotoContent: true, telegramPhotoMimeType: true, telegramPhotoFetchedAt: true } });
    if (!account) return null;
    if (account.telegramPhotoContent && account.telegramPhotoMimeType && account.telegramPhotoFetchedAt && Date.now() - account.telegramPhotoFetchedAt.getTime() < 24 * 60 * 60_000) return { buffer: Buffer.from(account.telegramPhotoContent), mimeType: account.telegramPhotoMimeType };
    try {
      const client = await this.getClient(socialMediaId, userId, role);
      const downloaded = await client.downloadProfilePhoto('me'); const buffer = Buffer.isBuffer(downloaded) ? downloaded : undefined;
      if (!buffer?.length || buffer.length > 5 * 1024 * 1024) { await this.prisma.socialMedia.update({ where: { id: socialMediaId }, data: { telegramPhotoStatus: 'NOT_AVAILABLE', telegramPhotoFetchedAt: new Date() } }); return null; }
      await this.prisma.socialMedia.update({ where: { id: socialMediaId }, data: { telegramPhotoContent: Uint8Array.from(buffer), telegramPhotoMimeType: 'image/jpeg', telegramPhotoHash: createHash('sha256').update(buffer).digest('hex'), telegramPhotoStatus: 'AVAILABLE', telegramPhotoFetchedAt: new Date() } });
      return { buffer, mimeType: 'image/jpeg' };
    } catch (error) { this.logger.warn(`Unable to fetch Telegram account profile photo for ${socialMediaId}: ${error instanceof Error ? error.message : 'unknown error'}`); await this.prisma.socialMedia.update({ where: { id: socialMediaId }, data: { telegramPhotoStatus: 'FAILED', telegramPhotoFetchedAt: new Date() } }); return null; }
  }

  async sendMessage(
    socialMediaId: string,
    userId: string,
    role: UserRole,
    peerId: string,
    text: string,
    clientRequestId: string = crypto.randomUUID(),
  ) {
    const conversation = await this.prisma.telegramConversation.findUnique({ where: { socialMediaId_telegramPeerId: { socialMediaId, telegramPeerId: peerId } }, select: { id: true } });
    if (!conversation) throw new NotFoundException('Conversation Telegram introuvable.');
    const outgoing = await this.prisma.telegramOutboundMessage.upsert({
      where: { socialMediaId_clientRequestId: { socialMediaId, clientRequestId } },
      create: { socialMediaId, conversationId: conversation.id, clientRequestId, text, status: 'PENDING' },
      update: {},
    });
    if (outgoing.status === 'SENT') return { id: outgoing.telegramMessageId, text: outgoing.text, date: Math.floor((outgoing.updatedAt ?? outgoing.createdAt).getTime() / 1000), outgoing: true, deliveryStatus: 'SENT', clientRequestId };
    await this.prisma.telegramOutboundMessage.update({ where: { id: outgoing.id }, data: { status: 'SENDING', attemptCount: { increment: 1 }, lastAttemptAt: new Date(), failureReason: null } });
    const client = await this.getClient(socialMediaId, userId, role);
    const peer = await this.resolvePeer(socialMediaId, client, peerId);
    try {
      const message = await client.sendMessage(peer, { message: text });
      await this.prisma.telegramOutboundMessage.update({ where: { id: outgoing.id }, data: { status: 'SENT', telegramMessageId: message.id } });
      await this.touchQueueActivity(userId, socialMediaId, peerId);
      return { id: message.id, text: message.message ?? '', date: message.date, outgoing: message.out, deliveryStatus: 'SENT', clientRequestId };
    } catch (error) {
      await this.prisma.telegramOutboundMessage.update({ where: { id: outgoing.id }, data: { status: 'FAILED', failureReason: error instanceof Error ? error.message.slice(0, 500) : 'Telegram send failed' } });
      throw error;
    }
  }

  async updateAccess(
    socialMediaId: string,
    grantedById: string,
    restrictedAccess: boolean,
    userIds: string[],
  ) {
    const account = await this.prisma.socialMedia.findUnique({
      where: { id: socialMediaId },
      select: { id: true },
    });
    if (!account) throw new BadRequestException('Compte social introuvable.');
    const uniqueUserIds = [...new Set(userIds)];
    if (uniqueUserIds.length) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: uniqueUserIds }, isActive: true },
        select: { id: true },
      });
      if (users.length !== uniqueUserIds.length) {
        throw new BadRequestException(
          'Un ou plusieurs utilisateurs sont introuvables ou inactifs.',
        );
      }
    }
    await this.prisma.$transaction([
      this.prisma.socialMedia.update({
        where: { id: socialMediaId },
        data: { restrictedAccess },
      }),
      this.prisma.socialMediaAccess.deleteMany({ where: { socialMediaId } }),
      ...(uniqueUserIds.length
        ? [
            this.prisma.socialMediaAccess.createMany({
              data: uniqueUserIds.map((userId) => ({
                socialMediaId,
                userId,
                grantedById,
              })),
            }),
          ]
        : []),
    ]);
    return { socialMediaId, restrictedAccess, userIds: uniqueUserIds };
  }

  async updateModel(socialMediaId: string, modelId: string) {
    const model = await this.prisma.creatorModel.findUnique({
      where: { id: modelId },
      select: { id: true },
    });
    if (!model) throw new BadRequestException('Modèle introuvable.');

    const assigned = await this.prisma.socialMedia.findFirst({
      where: { modelId, NOT: { id: socialMediaId } },
      select: { id: true },
    });
    if (assigned) {
      throw new BadRequestException(
        'Ce modèle est déjà associé à un autre compte.',
      );
    }
    try {
      return await this.prisma.socialMedia.update({
        where: { id: socialMediaId },
        data: { modelId },
        select: {
          id: true,
          modelId: true,
          model: {
            select: {
              id: true,
              name: true,
              description: true,
              languages: true,
              availability: true,
              notes: true,
            },
          },
        },
      });
    } catch {
      throw new BadRequestException('Compte social introuvable.');
    }
  }

  async disconnect(socialMediaId: string) {
    const account = await this.prisma.socialMedia.findUnique({
      where: { id: socialMediaId },
      select: { sessionEncrypted: true },
    });
    if (!account) throw new BadRequestException('Compte social introuvable.');
    let client = this.clients.get(socialMediaId);
    if (!client) {
      client = this.createClient(
        new StringSession(
          decryptTelegramSession(this.config, account.sessionEncrypted),
        ),
      );
      await client.connect();
    }
    this.clients.delete(socialMediaId);
    this.peers.delete(socialMediaId);
    if (client) await client.logOut().catch(() => client.disconnect());
    await this.prisma.socialMedia.delete({ where: { id: socialMediaId } });
    return { disconnected: true, socialMediaId };
  }

  async onModuleDestroy() {
    for (const pendingUserId of this.pendingLogins.keys()) {
      await this.clearPending(pendingUserId);
    }
    await Promise.all(
      [...this.clients.values()].map((client) =>
        client.disconnect().catch(() => undefined),
      ),
    );
    this.clients.clear();
    this.peers.clear();
  }

  private queueExpiryCutoff() {
    return new Date(Date.now() - QUEUE_IDLE_MS);
  }

  private async pruneExpiredQueueEntries() {
    await this.prisma.telegramQueueEntry.deleteMany({
      where: {
        isPinned: false,
        lastActivityAt: { lte: this.queueExpiryCutoff() },
      },
    });
  }

  private async lockUserQueue(
    transaction: Prisma.TransactionClient,
    userId: string,
  ) {
    await transaction.$queryRaw`
      SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE
    `;
  }

  private async touchQueueActivity(
    userId: string,
    socialMediaId: string,
    peerId: string,
  ) {
    await this.prisma.telegramQueueEntry.updateMany({
      where: {
        userId,
        socialMediaId,
        peerId,
        OR: [
          { isPinned: true },
          { lastActivityAt: { gt: this.queueExpiryCutoff() } },
        ],
      },
      data: { lastActivityAt: new Date() },
    });
  }

  private telegramMediaType(message: Api.Message) {
    const media = message.media;
    const mediaName = media?.className;
    if (mediaName === 'MessageMediaPhoto') return 'image' as const;
    if (
      mediaName !== 'MessageMediaDocument' ||
      !media ||
      !('document' in media) ||
      media.document?.className !== 'Document'
    ) {
      return null;
    }
    const mimeType = media.document.mimeType;
    if (mimeType.startsWith('image/')) return 'image' as const;
    if (mimeType.startsWith('video/') || media.video) return 'video' as const;
    return null;
  }

  private telegramMediaMimeType(message: Api.Message) {
    const media = message.media;
    if (
      media?.className === 'MessageMediaDocument' &&
      'document' in media &&
      media.document?.className === 'Document'
    ) {
      return media.document.mimeType;
    }
    if (media?.className === 'MessageMediaPhoto') return 'image/jpeg';
    return null;
  }

  private telegramNotificationText(message: Api.Message) {
    const service = message as unknown as {
      action?: {
        className?: string;
        title?: string;
        message?: string;
        users?: unknown[];
      };
      actionEntities?: unknown[];
    };
    const action = service.action;
    if (!action) return null;
    if (action.message) return action.message;

    const users = (service.actionEntities ?? [])
      .map((entity) => {
        if (!entity || typeof entity !== 'object') return '';
        const user = entity as {
          firstName?: string;
          lastName?: string;
          title?: string;
        };
        return (
          [user.firstName, user.lastName].filter(Boolean).join(' ') ||
          user.title ||
          ''
        );
      })
      .filter(Boolean);

    switch (action.className) {
      case 'MessageActionChatCreate':
      case 'MessageActionChannelCreate':
        return action.title
          ? `Création de « ${action.title} »`
          : 'Conversation créée';
      case 'MessageActionChatEditTitle':
        return action.title
          ? `Nom changé en « ${action.title} »`
          : 'Nom de la conversation modifié';
      case 'MessageActionChatAddUser':
        return users.length
          ? `${users.join(', ')} ajouté${users.length > 1 ? 's' : ''}`
          : 'Membre ajouté';
      case 'MessageActionChatDeleteUser':
        return users.length
          ? `${users.join(', ')} supprimé${users.length > 1 ? 's' : ''}`
          : 'Membre supprimé';
      case 'MessageActionChatJoinedByLink':
        return 'A rejoint via un lien d’invitation';
      case 'MessageActionPinMessage':
        return 'Message épinglé';
      case 'MessageActionHistoryClear':
        return 'Historique effacé';
      case 'MessageActionScreenshotTaken':
        return 'Capture d’écran effectuée';
      default:
        return (
          action.className?.replace(/^MessageAction/, '') ??
          'Notification Telegram'
        );
    }
  }

  private async saveAccount(pending: PendingLogin, telegramUser: Api.TypeUser) {
    const serializedSession = pending.client.session.save();
    if (!serializedSession) {
      throw new ServiceUnavailableException(
        'La session Telegram n’a pas pu être sérialisée.',
      );
    }
    const encryptedSession = encryptTelegramSession(this.config, serializedSession);
    const telegramUserId =
      'id' in telegramUser ? telegramUser.id.toString() : null;
    if (telegramUserId) {
      const duplicate = await this.prisma.socialMedia.findFirst({
        where: { platform: 'TELEGRAM', telegramUserId },
        select: { id: true },
      });
      if (duplicate) {
        throw new BadRequestException(
          'Ce compte Telegram est déjà enregistré.',
        );
      }
    }
    const account = await this.prisma.socialMedia.create({
      data: {
        addedById: pending.addedById,
        displayName: pending.displayName,
        phoneNumber: pending.phoneNumber,
        telegramUserId,
        sessionEncrypted: encryptedSession,
      },
    });
    clearTimeout(pending.timer);
    this.pendingLogins.delete(pending.addedById);
    this.clients.set(account.id, pending.client);
    return account;
  }

  private async getClient(
    socialMediaId: string,
    userId: string,
    role: UserRole,
  ) {
    await this.assertAccess(socialMediaId, userId, role);
    const active = this.clients.get(socialMediaId);
    if (active) return active;

    const account = await this.prisma.socialMedia.findUnique({
      where: { id: socialMediaId },
      select: { sessionEncrypted: true },
    });
    if (!account)
      throw new BadRequestException('Aucun compte Telegram connecté.');

    const client = this.createClient(
      new StringSession(
        decryptTelegramSession(this.config, account.sessionEncrypted),
      ),
    );
    try {
      await client.connect();
      if (!(await client.checkAuthorization())) {
        await this.prisma.socialMedia.delete({ where: { id: socialMediaId } });
        throw new BadRequestException(
          'La session Telegram a expiré. Reconnectez le compte.',
        );
      }
      this.clients.set(socialMediaId, client);
      return client;
    } catch (error) {
      await client.disconnect().catch(() => undefined);
      throw error instanceof BadRequestException
        ? error
        : this.toRequestError(error);
    }
  }

  private async assertAccess(
    socialMediaId: string,
    userId: string,
    role: UserRole,
  ) {
    const account = await this.prisma.socialMedia.findUnique({
      where: { id: socialMediaId },
      select: {
        restrictedAccess: true,
        addedById: true,
        accessGrants: { where: { userId }, select: { userId: true } },
      },
    });
    if (!account) throw new BadRequestException('Compte social introuvable.');
    const isAdmin = role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
    const hasAccess =
      !account.restrictedAccess ||
      account.addedById === userId ||
      isAdmin ||
      account.accessGrants.length > 0;
    if (!hasAccess)
      throw new ForbiddenException('Accès à ce compte social refusé.');
  }

  private async resolvePeer(
    socialMediaId: string,
    client: TelegramClient,
    peerId: string,
  ) {
    const cached = this.peers.get(socialMediaId)?.get(peerId);
    if (cached) return cached;
    const dialogs = await client.getDialogs({ limit: 200 });
    const dialog = dialogs.find((item) => item.id?.toString() === peerId);
    const resolved = dialog?.entity ?? (await client.getEntity(peerId));
    const entity = Array.isArray(resolved) ? resolved[0] : resolved;
    if (!entity)
      throw new BadRequestException('Conversation Telegram introuvable.');
    const accountPeers = this.peers.get(socialMediaId) ?? new Map();
    accountPeers.set(peerId, entity);
    this.peers.set(socialMediaId, accountPeers);
    return entity;
  }

  private createClient(session: StringSession) {
    return new TelegramClient(
      session,
      this.apiCredentials().apiId,
      this.apiCredentials().apiHash,
      { connectionRetries: 3 },
    );
  }

  private apiCredentials() {
    const apiId = Number(this.config.get<string>('TELEGRAM_API_ID'));
    const apiHash = this.config.get<string>('TELEGRAM_API_HASH');
    if (!Number.isInteger(apiId) || apiId <= 0 || !apiHash) {
      throw new ServiceUnavailableException(
        'Configurez TELEGRAM_API_ID et TELEGRAM_API_HASH dans le backend.',
      );
    }
    return { apiId, apiHash };
  }

  private getPending(userId: string, phoneNumber: string) {
    const pending = this.pendingLogins.get(userId);
    if (
      !pending ||
      pending.phoneNumber !== phoneNumber ||
      pending.expiresAt <= Date.now()
    ) {
      throw new BadRequestException(
        'Aucune connexion en attente pour ce numéro. Demandez un nouveau code.',
      );
    }
    return pending;
  }

  private async clearPending(userId: string) {
    const pending = this.pendingLogins.get(userId);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingLogins.delete(userId);
    await pending.client.disconnect().catch(() => undefined);
  }

  private telegramUser(user: Api.TypeUser) {
    return {
      id: 'id' in user ? user.id.toString() : null,
      username: 'username' in user ? (user.username ?? null) : null,
      firstName: 'firstName' in user ? (user.firstName ?? null) : null,
      lastName: 'lastName' in user ? (user.lastName ?? null) : null,
    };
  }

  private errorCode(error: unknown) {
    return typeof error === 'object' && error && 'errorMessage' in error
      ? String(error.errorMessage)
      : '';
  }

  private toRequestError(error: unknown) {
    if (
      error instanceof BadRequestException ||
      error instanceof ServiceUnavailableException
    ) {
      return error;
    }
    const message =
      error instanceof Error ? error.message : 'Erreur Telegram inconnue.';
    return new BadRequestException(message.slice(0, 300));
  }
}
