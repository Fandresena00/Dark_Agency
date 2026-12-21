import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRequire } from 'node:module';

interface QueryResult<Row> {
  rows: Row[];
}

interface AdvisoryLockConnection {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(sql: string, values: readonly unknown[]): Promise<QueryResult<Row>>;
  on(event: 'error' | 'end', listener: (error?: Error) => void): void;
}

interface AdvisoryLockConnectionConstructor {
  new (options: { connectionString: string }): AdvisoryLockConnection;
}

interface AdvisoryLockResult {
  acquired: boolean;
}

/**
 * Holds session-scoped PostgreSQL advisory locks for Telegram accounts owned by
 * this worker. PostgreSQL releases every lock if this dedicated connection or
 * the worker dies, preventing a stale process from retaining ownership.
 */
@Injectable()
export class TelegramAccountLockService implements OnModuleDestroy {
  private readonly logger = new Logger(TelegramAccountLockService.name);
  private readonly heldAccountIds = new Set<string>();
  private connection?: AdvisoryLockConnection;
  private unavailable = false;

  constructor(private readonly config: ConfigService) {}

  async acquire(accountId: string) {
    if (this.heldAccountIds.has(accountId)) return true;
    const connection = await this.getConnection();
    const result = await connection.query<AdvisoryLockResult>(
      'SELECT pg_try_advisory_lock(hashtextextended($1::text, 0)) AS acquired',
      [accountId],
    );
    const acquired = result.rows[0]?.acquired === true;
    if (acquired) this.heldAccountIds.add(accountId);
    return acquired;
  }

  async release(accountId: string) {
    if (!this.heldAccountIds.delete(accountId)) return;
    if (!this.connection || this.unavailable) return;
    try {
      await this.connection.query(
        'SELECT pg_advisory_unlock(hashtextextended($1::text, 0))',
        [accountId],
      );
    } catch (error) {
      this.logger.warn(
        `Unable to release Telegram account lock ${accountId}: ${this.errorMessage(error)}`,
      );
    }
  }

  owns(accountId: string) {
    return !this.unavailable && this.heldAccountIds.has(accountId);
  }

  async onModuleDestroy() {
    const connection = this.connection;
    this.connection = undefined;
    this.unavailable = true;
    this.heldAccountIds.clear();
    await connection?.end().catch((error: unknown) =>
      this.logger.warn(
        `Unable to close Telegram advisory-lock connection: ${this.errorMessage(error)}`,
      ),
    );
  }

  private async getConnection() {
    if (this.connection && !this.unavailable) return this.connection;
    const connectionString = this.config.get<string>('DATABASE_URL');
    if (!connectionString) {
      throw new ServiceUnavailableException(
        'DATABASE_URL est requis pour démarrer le Telegram Worker.',
      );
    }

    const require = createRequire(import.meta.url);
    const { Client } = require('pg') as {
      Client: AdvisoryLockConnectionConstructor;
    };
    const connection = new Client({ connectionString });
    connection.on('error', (error) => this.markUnavailable(error));
    connection.on('end', () => this.markUnavailable());
    await connection.connect();
    this.connection = connection;
    this.unavailable = false;
    return connection;
  }

  private markUnavailable(error?: Error) {
    if (this.unavailable) return;
    this.unavailable = true;
    this.heldAccountIds.clear();
    this.logger.error(
      error
        ? `Telegram advisory-lock connection lost: ${error.message}`
        : 'Telegram advisory-lock connection closed.',
    );
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'unknown error';
  }
}
