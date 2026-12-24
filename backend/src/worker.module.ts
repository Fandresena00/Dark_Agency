import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JobsModule } from './jobs/jobs.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TelegramWorkerModule } from './telegram-worker/telegram-worker.module.js';
import { PaymentsModule } from './payments/payments.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, JobsModule, TelegramWorkerModule, PaymentsModule],
})
export class WorkerModule {}
