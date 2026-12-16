import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramService } from './telegram.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [TelegramController],
  providers: [TelegramService],
})
export class TelegramModule {}
