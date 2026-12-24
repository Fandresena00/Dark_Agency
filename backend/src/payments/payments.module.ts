import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { NowPaymentsClient } from './nowpayments.client.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';

@Module({ imports: [PrismaModule, JobsModule], controllers: [PaymentsController], providers: [PaymentsService, NowPaymentsClient], exports: [PaymentsService] })
export class PaymentsModule {}
