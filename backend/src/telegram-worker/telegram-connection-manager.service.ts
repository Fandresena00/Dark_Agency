import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TelegramClient } from 'teleproto';
import { StringSession } from 'teleproto/sessions';
import { decryptTelegramSession } from '../telegram/telegram-session-crypto.js';
import { TelegramAccountLockService } from './telegram-account-lock.service.js';

export interface TelegramWorkerAccount {
  id: string;
  sessionEncrypted: string;
}

/** Owns long-lived MTProto clients, exclusively for accounts locked by this Worker. */
@Injectable()
export class TelegramConnectionManager implements OnModuleDestroy {
  private readonly clients = new Map<string, TelegramClient>();
  private readonly connecting = new Map<string, Promise<TelegramClient>>();
  private readonly logger = new Logger(TelegramConnectionManager.name);

  constructor(
    private readonly config: ConfigService,
    private readonly accountLocks: TelegramAccountLockService,
  ) {}

  async connect(account: TelegramWorkerAccount) {
    const active = this.clients.get(account.id);
    if (active) return active;
    const pending = this.connecting.get(account.id);
    if (pending) return pending;
    if (!this.accountLocks.owns(account.id)) {
      throw new ServiceUnavailableException(
        'Ce Worker ne possède pas la connexion Telegram demandée.',
      );
    }
    const pendingConnection = this.createAndConnect(account);
    this.connecting.set(account.id, pendingConnection);
    try {
      const client = await pendingConnection;
      this.clients.set(account.id, client);
      return client;
    } finally {
      this.connecting.delete(account.id);
    }
  }

  get(accountId: string) {
    return this.accountLocks.owns(accountId)
      ? this.clients.get(accountId)
      : undefined;
  }

  async disconnect(accountId: string) {
    const client = this.clients.get(accountId);
    this.clients.delete(accountId);
    await client?.disconnect().catch((error: unknown) =>
      this.logger.warn(
        `Unable to disconnect Telegram account ${accountId}: ${this.errorMessage(error)}`,
      ),
    );
  }

  async onModuleDestroy() {
    await Promise.all([...this.clients.keys()].map((id) => this.disconnect(id)));
  }

  private async createAndConnect(account: TelegramWorkerAccount) {
    const client = new TelegramClient(
      new StringSession(decryptTelegramSession(this.config, account.sessionEncrypted)),
      this.apiCredentials().apiId,
      this.apiCredentials().apiHash,
      {
        connectionRetries: 3,
        autoReconnect: true,
        reconnectRetries: 5,
        sequentialUpdates: 'chat',
        catchUp: true,
      },
    );
    try {
      await client.connect();
      if (!(await client.checkAuthorization())) {
        throw new ServiceUnavailableException(
          'La session Telegram a expiré. Reconnectez le compte.',
        );
      }
      if (!this.accountLocks.owns(account.id)) {
        throw new ServiceUnavailableException(
          'La propriété de la connexion Telegram a été perdue.',
        );
      }
      return client;
    } catch (error) {
      await client.disconnect().catch(() => undefined);
      throw error;
    }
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

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'unknown error';
  }
}
