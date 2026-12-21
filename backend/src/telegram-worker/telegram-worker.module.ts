import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TelegramAccountLockService } from './telegram-account-lock.service.js';
import { TelegramConnectionManager } from './telegram-connection-manager.service.js';
import { TelegramPersistenceManager } from './telegram-persistence-manager.service.js';
import { TelegramUpdateHandler } from './telegram-update-handler.service.js';
import { TelegramWorkerService } from './telegram-worker.service.js';

@Module({
  imports: [PrismaModule],
  providers: [
    TelegramAccountLockService,
    TelegramConnectionManager,
    TelegramPersistenceManager,
    TelegramUpdateHandler,
    TelegramWorkerService,
  ],
})
export class TelegramWorkerModule {}
