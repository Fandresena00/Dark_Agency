import { Injectable, Logger } from '@nestjs/common';
import { TelegramClient } from 'teleproto';
import {
  DeletedMessage,
  type DeletedMessageEvent,
  EditedMessage,
  type EditedMessageEvent,
  NewMessage,
  type NewMessageEvent,
} from 'teleproto/events';
import type { EventBuilder } from 'teleproto/events/common';
import { Api } from 'teleproto/tl';
import { TelegramPersistenceManager } from './telegram-persistence-manager.service.js';

@Injectable()
export class TelegramUpdateHandler {
  private readonly logger = new Logger(TelegramUpdateHandler.name);
  private readonly handlers = new Map<
    string,
    Array<[(event: any) => void, EventBuilder]>
  >();

  constructor(private readonly persistence: TelegramPersistenceManager) {}

  attach(accountId: string, client: TelegramClient) {
    if (this.handlers.has(accountId)) return;
    const newMessage = new NewMessage({});
    const editedMessage = new EditedMessage({});
    const deletedMessage = new DeletedMessage({});
    const registered: Array<[(event: any) => void, EventBuilder]> = [
      [
        (event: NewMessageEvent) => {
          void this.persistNewMessage(accountId, event);
        },
        newMessage,
      ],
      [
        (event: EditedMessageEvent) => {
          void this.persistEditedMessage(accountId, event);
        },
        editedMessage,
      ],
      [
        (event: DeletedMessageEvent) => {
          void this.persistDeletedMessage(accountId, event);
        },
        deletedMessage,
      ],
    ];
    for (const [callback, builder] of registered) {
      client.addEventHandler(callback, builder);
    }
    this.handlers.set(accountId, registered);
  }

  detach(accountId: string, client: TelegramClient) {
    for (const [callback, builder] of this.handlers.get(accountId) ?? []) {
      client.removeEventHandler(callback, builder);
    }
    this.handlers.delete(accountId);
  }

  private async persistNewMessage(accountId: string, event: NewMessageEvent) {
    const message = event.message;
    const peerId = message.chatId?.toString();
    if (!peerId || !message.id) return;
    try {
      await this.persistence.upsertMessage({
        socialMediaId: accountId,
        peerId,
        message: {
          telegramMessageId: message.id,
          senderTelegramId: message.senderId?.toString() ?? null,
          outgoing: Boolean(message.out),
          text: message.message ?? '',
          sentAt: new Date(message.date * 1000),
          replyToTelegramMessageId: message.replyTo?.replyToMsgId ?? null,
          mediaType: this.mediaType(message),
          mediaMimeType: this.mediaMimeType(message),
          rawMetadata: { className: String(message.className) },
        },
      });
    } catch (error) {
      this.logger.error(
        `Unable to persist Telegram message ${accountId}/${peerId}/${message.id}: ${this.errorMessage(error)}`,
      );
    }
  }

  private async persistEditedMessage(accountId: string, event: EditedMessageEvent) {
    const message = event.message;
    const peerId = message.chatId?.toString();
    if (!peerId || !message.id) return;
    try {
      await this.persistence.markEdited(
        accountId,
        peerId,
        message.id,
        message.message ?? '',
        new Date((message.editDate ?? message.date) * 1000),
      );
    } catch (error) {
      this.logger.error(
        `Unable to persist Telegram edit ${accountId}/${peerId}/${message.id}: ${this.errorMessage(error)}`,
      );
    }
  }

  private async persistDeletedMessage(accountId: string, event: DeletedMessageEvent) {
    const peerId = this.deletedPeerId(event);
    if (!peerId) {
      // Telegram does not identify the peer for private-chat deletions. Do not
      // guess: message ids may overlap with channel message ids.
      this.logger.debug(
        `Ignoring peer-less Telegram deletion for ${accountId}; it cannot be applied safely.`,
      );
      return;
    }
    try {
      await this.persistence.markDeleted(accountId, peerId, event.deletedIds);
    } catch (error) {
      this.logger.error(
        `Unable to persist Telegram deletion ${accountId}/${peerId}: ${this.errorMessage(error)}`,
      );
    }
  }

  private deletedPeerId(event: DeletedMessageEvent) {
    const peer = event.peer;
    return peer && typeof peer === 'object' && 'id' in peer && peer.id
      ? String(peer.id)
      : undefined;
  }

  private mediaType(message: Api.Message) {
    const media = message.media;
    if (media?.className === 'MessageMediaPhoto') return 'image';
    if (
      media?.className === 'MessageMediaDocument' &&
      'document' in media &&
      media.document?.className === 'Document'
    ) {
      const mimeType = media.document.mimeType;
      if (mimeType.startsWith('image/')) return 'image';
      if (mimeType.startsWith('video/') || message.video) return 'video';
    }
    return null;
  }

  private mediaMimeType(message: Api.Message) {
    const media = message.media;
    if (
      media?.className === 'MessageMediaDocument' &&
      'document' in media &&
      media.document?.className === 'Document'
    ) {
      return media.document.mimeType;
    }
    return media?.className === 'MessageMediaPhoto' ? 'image/jpeg' : null;
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'unknown error';
  }
}
