import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramAccountLockService } from './telegram-account-lock.service.js';

/**
 * Discovers accounts and claims their ownership. MTProto clients are added in
 * the next incremental phase; keeping discovery separate makes ownership
 * testable without connecting to Telegram.
 */
@Injectable()
export class TelegramWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramWorkerService.name);
  private readonly ownedAccountIds = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly accountLocks: TelegramAccountLockService,
  ) {}

  async onModuleInit() {
    const accounts = await this.prisma.socialMedia.findMany({
      where: { platform: 'TELEGRAM' },
      select: { id: true },
    });
    for (const account of accounts) {
      if (await this.accountLocks.acquire(account.id)) {
        this.ownedAccountIds.add(account.id);
      }
    }
    this.logger.log(
      `Telegram Worker owns ${this.ownedAccountIds.size}/${accounts.length} account lock(s).`,
    );
  }

  async onModuleDestroy() {
    await Promise.all(
      [...this.ownedAccountIds].map(async (accountId) => {
        this.ownedAccountIds.delete(accountId);
        await this.accountLocks.release(accountId);
      }),
    );
  }
}
