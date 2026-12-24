import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, PaymentProvider, PaymentStatus, PpvOrderStatus, UserRole } from '../generated/prisma/client.js';
import { JobsService } from '../jobs/jobs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NowPaymentsClient, type NowPaymentsPaymentPayload } from './nowpayments.client.js';

const QUEUES = { processIpn: 'nowpayments.process-ipn', verify: 'nowpayments.verify-payment', expire: 'nowpayments.expire-invoice', reconcile: 'nowpayments.reconcile-payments', importHistory: 'nowpayments.import-history', unlock: 'ppv.unlock-media', ledger: 'ppv.update-sale-ledger' } as const;
type Job = { paymentId?: string; eventId?: string; runId?: string };

@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new Logger(PaymentsService.name);
  constructor(private readonly prisma: PrismaService, private readonly jobs: JobsService, private readonly now: NowPaymentsClient, private readonly config: ConfigService) {}

  async onModuleInit() {
    await this.jobs.registerWorker<Job>(QUEUES.processIpn, (job) => this.processIpn(job.eventId!));
    await this.jobs.registerWorker<Job>(QUEUES.verify, (job) => this.verifyPayment(job.paymentId!));
    await this.jobs.registerWorker<Job>(QUEUES.expire, (job) => this.expirePayment(job.paymentId));
    await this.jobs.registerWorker<Job>(QUEUES.reconcile, () => this.reconcile());
    await this.jobs.registerWorker<Job>(QUEUES.importHistory, (job) => this.importHistory(job.runId!));
    await this.jobs.registerWorker<Job>(QUEUES.unlock, (job) => this.unlockMedia(job.paymentId!));
    await this.jobs.registerWorker<Job>(QUEUES.ledger, (job) => this.updateLedger(job.paymentId!));
    await this.jobs.schedule(QUEUES.reconcile, '15 2 * * *', {});
    await this.jobs.schedule(QUEUES.expire, '7 * * * *', {});
  }

  async createOrder(input: { socialMediaId: string; conversationId: string; mediaId: string }, user: { id: string; role: UserRole }) {
    await this.assertAccountAccess(input.socialMediaId, user.id, user.role);
    const [conversation, media] = await Promise.all([
      this.prisma.telegramConversation.findFirst({ where: { id: input.conversationId, socialMediaId: input.socialMediaId } }),
      this.prisma.mediaAsset.findUnique({ where: { id: input.mediaId } }),
    ]);
    if (!conversation || !media) throw new BadRequestException('Conversation or media is unavailable.');
    const chatterId = await this.resolveAssignedChatter(input.socialMediaId, conversation.telegramPeerId, user);
    const price = await this.prisma.ppvMediaPrice.findUnique({ where: { mediaId_chatterId: { mediaId: input.mediaId, chatterId } } });
    if (!price?.isActive) throw new BadRequestException('The assigned chatter has no active PPV price configured for this media.');
    if (media.modelId !== (await this.prisma.socialMedia.findUniqueOrThrow({ where: { id: input.socialMediaId }, select: { modelId: true } })).modelId) throw new BadRequestException('Media does not belong to this Telegram account model.');
    if (price.priceUsd.lte(0)) throw new BadRequestException('The PPV price must be positive.');
    return this.prisma.ppvOrder.create({ data: { ...input, chatterId, priceUsd: price.priceUsd, customerDisplayName: conversation.title ?? conversation.username ?? conversation.telegramPeerId } });
  }

  async setPrice(input: { chatterId: string; mediaId: string; priceUsd: string }) {
    const price = this.decimal(input.priceUsd);
    if (!price || price.lte(0)) throw new BadRequestException('The PPV price must be a positive decimal.');
    const [chatter, media] = await Promise.all([this.prisma.user.findFirst({ where: { id: input.chatterId, role: UserRole.CHATTEUR } }), this.prisma.mediaAsset.findUnique({ where: { id: input.mediaId } })]);
    if (!chatter || !media) throw new NotFoundException('Chatter or media not found.');
    return this.prisma.ppvMediaPrice.upsert({ where: { mediaId_chatterId: { mediaId: input.mediaId, chatterId: input.chatterId } }, create: { mediaId: input.mediaId, chatterId: input.chatterId, priceUsd: price }, update: { priceUsd: price, isActive: true } });
  }

  async getPrice(mediaId: string, socialMediaId: string, conversationId: string, user: { id: string; role: UserRole }) {
    await this.assertAccountAccess(socialMediaId, user.id, user.role);
    const conversation = await this.prisma.telegramConversation.findFirst({ where: { id: conversationId, socialMediaId }, select: { telegramPeerId: true } });
    if (!conversation) throw new NotFoundException('Telegram conversation not found.');
    const chatterId = await this.resolveAssignedChatter(socialMediaId, conversation.telegramPeerId, user);
    const price = await this.prisma.ppvMediaPrice.findUnique({ where: { mediaId_chatterId: { mediaId, chatterId } } });
    if (!price?.isActive) throw new NotFoundException('The assigned chatter has no active PPV price configured for this media.');
    return { ...price, currency: 'USD', chatterId };
  }

  async listOrders(user: { id: string; role: UserRole }, conversationId?: string) {
    return this.prisma.ppvOrder.findMany({
      where: { ...(conversationId ? { conversationId } : {}), ...(user.role === UserRole.CHATTEUR ? { chatterId: user.id } : {}) },
      include: { media: { select: { id: true, name: true } }, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async getOrder(id: string, user: { id: string; role: UserRole }) {
    const order = await this.prisma.ppvOrder.findUnique({ include: { media: true, conversation: true, chatter: { select: { id: true, username: true, name: true } }, payments: { orderBy: { createdAt: 'desc' } } }, where: { id } });
    if (!order || (user.role === UserRole.CHATTEUR && order.chatterId !== user.id)) throw new NotFoundException('PPV order not found.');
    return order;
  }

  async createPaymentLink(orderId: string, user: { id: string; role: UserRole }) {
    const order = await this.prisma.ppvOrder.findUnique({ include: { media: true }, where: { id: orderId } });
    if (!order) throw new NotFoundException('PPV order not found.');
    await this.assertAccountAccess(order.socialMediaId, user.id, user.role);
    if (user.role === UserRole.CHATTEUR && order.chatterId !== user.id) throw new ForbiddenException();
    if (order.status !== PpvOrderStatus.PENDING) throw new BadRequestException('This order is no longer payable.');
    const payment = await this.prisma.payment.create({ data: { orderId, provider: PaymentProvider.NOWPAYMENTS, amountUsd: order.priceUsd } });
    const publicApiUrl = this.config.get<string>('PUBLIC_API_URL');
    try {
      const invoice = await this.now.createInvoice({ price_amount: order.priceUsd.toString(), price_currency: 'usd', order_id: order.id, order_description: `PPV media: ${order.media.name}`, ipn_callback_url: publicApiUrl ? `${publicApiUrl.replace(/\/$/, '')}/webhooks/nowpayments` : undefined });
      const updated = await this.prisma.payment.update({ where: { id: payment.id }, data: this.paymentData(invoice) });
      if (!updated.invoiceUrl) throw new BadRequestException('NOWPayments did not return an invoice URL.');
      return { orderId, paymentId: updated.id, paymentUrl: updated.invoiceUrl };
    } catch (error) {
      await this.prisma.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED } });
      throw error;
    }
  }

  async receiveIpn(payload: NowPaymentsPaymentPayload, signature?: string) {
    const { payloadHash, verifyNowPaymentsSignature } = await import('./nowpayments-ipn.js');
    if (!verifyNowPaymentsSignature(payload, signature, this.config.get('NOWPAYMENTS_IPN_SECRET'))) throw new ForbiddenException('Invalid NOWPayments IPN signature.');
    const hash = payloadHash(payload);
    const event = await this.prisma.paymentWebhookEvent.upsert({ where: { payloadHash: hash }, create: { provider: PaymentProvider.NOWPAYMENTS, payloadHash: hash, providerPaymentId: this.stringValue(payload.payment_id), payload: payload as Prisma.InputJsonValue, signature }, update: {} });
    if (!event.processedAt) await this.jobs.enqueue(QUEUES.processIpn, { eventId: event.id });
    return { accepted: true };
  }

  async processIpn(eventId: string) {
    const event = await this.prisma.paymentWebhookEvent.findUnique({ where: { id: eventId } });
    if (!event || event.processedAt) return;
    const payload = event.payload as unknown as NowPaymentsPaymentPayload;
    const paymentId = this.stringValue(payload.payment_id);
    if (!paymentId) { await this.failEvent(eventId, 'Missing provider payment id'); return; }
    const payment = await this.findOrImportPayment(payload, false);
    await this.prisma.paymentWebhookEvent.update({ where: { id: eventId }, data: { paymentId: payment.id } });
    await this.jobs.enqueue(QUEUES.verify, { paymentId: payment.id });
    await this.prisma.paymentWebhookEvent.update({ where: { id: eventId }, data: { processedAt: new Date(), processingError: null } });
  }

  async verifyPayment(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment?.providerPaymentId) return;
    const verified = await this.now.getPayment(payment.providerPaymentId);
    const amount = this.decimal(verified.price_amount);
    if (!amount || !amount.equals(payment.amountUsd) || String(verified.price_currency ?? '').toLowerCase() !== 'usd') {
      await this.prisma.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED, originalPayload: verified as Prisma.InputJsonValue } });
      return;
    }
    const updated = await this.prisma.payment.update({ where: { id: payment.id }, data: { ...this.paymentData(verified), originalPayload: verified as Prisma.InputJsonValue } });
    if (updated.status === PaymentStatus.FINISHED && updated.orderId) {
      await this.jobs.enqueue(QUEUES.unlock, { paymentId });
      await this.jobs.enqueue(QUEUES.ledger, { paymentId });
    }
  }

  async unlockMedia(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ include: { order: true }, where: { id: paymentId } });
    if (!payment?.orderId || payment.status !== PaymentStatus.FINISHED) return;
    await this.prisma.ppvOrder.updateMany({ where: { id: payment.orderId, status: PpvOrderStatus.PENDING }, data: { status: PpvOrderStatus.PAID, unlockedAt: new Date() } });
    // Delivery remains a Telegram worker concern. This durable state is the only
    // authorization signal it needs before sending the protected media.
  }

  async updateLedger(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ include: { order: true }, where: { id: paymentId } });
    if (!payment?.order || payment.status !== PaymentStatus.FINISHED) return;
    await this.prisma.ppvSaleLedger.upsert({ where: { orderId: payment.orderId! }, create: { orderId: payment.orderId!, paymentId: payment.id, chatterId: payment.order.chatterId, grossUsd: payment.order.priceUsd, netReceivedAmount: payment.netReceivedAmount, netReceivedCurrency: payment.netReceivedCurrency, occurredAt: payment.providerUpdatedAt ?? new Date() }, update: {} });
  }

  async expirePayment(paymentId?: string) {
    if (!paymentId) {
      await this.prisma.payment.updateMany({ where: { status: PaymentStatus.WAITING, expiresAt: { lte: new Date() } }, data: { status: PaymentStatus.EXPIRED } });
      return;
    }
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.status === PaymentStatus.FINISHED || !payment.expiresAt || payment.expiresAt > new Date()) return;
    await this.prisma.payment.updateMany({ where: { id: paymentId, status: PaymentStatus.WAITING }, data: { status: PaymentStatus.EXPIRED } });
  }

  async reconcile() {
    const run = await this.startSync('DAILY', new Date(Date.now() - 48 * 3600_000), new Date());
    await this.importHistory(run.id);
  }

  async startHistoricalImport() {
    const end = new Date(); const start = new Date(end); start.setUTCMonth(start.getUTCMonth() - 24);
    const run = await this.startSync('HISTORY', start, end); await this.jobs.enqueue(QUEUES.importHistory, { runId: run.id }); return run;
  }

  listSyncRuns() { return this.prisma.paymentSyncRun.findMany({ where: { provider: PaymentProvider.NOWPAYMENTS }, orderBy: { createdAt: 'desc' }, take: 100 }); }

  async resumeHistoricalImport(runId: string) {
    const run = await this.prisma.paymentSyncRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException('Synchronization run not found.');
    if (run.status === 'COMPLETED') return run;
    const resumed = await this.prisma.paymentSyncRun.update({ where: { id: runId }, data: { status: 'RUNNING', lastError: null } });
    await this.jobs.enqueue(QUEUES.importHistory, { runId });
    return resumed;
  }

  async importHistory(runId: string) {
    const run = await this.prisma.paymentSyncRun.findUnique({ where: { id: runId } }); if (!run || run.status === 'COMPLETED') return;
    try {
      for (let windowStart = new Date(run.windowStart); windowStart < run.windowEnd; ) {
        const windowEnd = new Date(Math.min(Date.UTC(windowStart.getUTCFullYear(), windowStart.getUTCMonth() + 1, 1), run.windowEnd.getTime()));
        let page = windowStart.getTime() === run.windowStart.getTime() ? run.currentPage : 0;
        for (;;) {
          const response = await this.now.listPayments({ dateFrom: windowStart.toISOString(), dateTo: windowEnd.toISOString(), limit: 500, page, sortBy: 'created_at', orderBy: 'asc' });
          const rows = (Array.isArray(response.data) ? response.data : (response as any).payments ?? []) as NowPaymentsPaymentPayload[];
          for (const row of rows) {
            const imported = await this.findOrImportPayment(row, true);
            if (imported.status === PaymentStatus.FINISHED && imported.orderId) {
              await this.jobs.enqueue(QUEUES.unlock, { paymentId: imported.id });
              await this.jobs.enqueue(QUEUES.ledger, { paymentId: imported.id });
            }
          }
          await this.prisma.paymentSyncRun.update({ where: { id: runId }, data: { currentPage: page + 1, importedCount: { increment: rows.length } } });
          if (rows.length < 500) break; page++;
        }
        windowStart = windowEnd; await this.prisma.paymentSyncRun.update({ where: { id: runId }, data: { windowStart, currentPage: 0 } });
      }
      await this.prisma.paymentSyncRun.update({ where: { id: runId }, data: { status: 'COMPLETED', completedAt: new Date() } });
    } catch (error) { this.logger.error(`Payment sync ${runId} failed`, error); await this.prisma.paymentSyncRun.update({ where: { id: runId }, data: { status: 'FAILED', lastError: error instanceof Error ? error.message : 'Unknown error' } }); throw error; }
  }

  async listPayments(query: any, user: { id: string; role: UserRole }) {
    const where: Prisma.PaymentWhereInput = { ...(query.status ? { status: query.status as PaymentStatus } : {}), ...(query.from || query.to ? { createdAt: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {}), ...(query.chatterId ? { order: { chatterId: query.chatterId } } : {}), ...(query.customerId ? { order: { conversationId: query.customerId } } : {}) };
    if (user.role === UserRole.CHATTEUR) where.order = { ...(where.order as object), chatterId: user.id };
    const [items, total] = await this.prisma.$transaction([this.prisma.payment.findMany({ where, include: { order: { include: { chatter: { select: { id: true, username: true, name: true } }, conversation: { select: { id: true, title: true, username: true, telegramPeerId: true } }, media: { select: { id: true, name: true } } } } }, orderBy: { [query.sortBy]: query.order }, skip: query.page * query.limit, take: query.limit }), this.prisma.payment.count({ where })]);
    return { items, total, page: query.page, limit: query.limit };
  }

  async getPayment(id: string, user: { id: string; role: UserRole }) { const payment = await this.prisma.payment.findUnique({ where: { id }, include: { order: { include: { chatter: true, conversation: true, media: true } }, webhookEvents: true } }); if (!payment || (user.role === UserRole.CHATTEUR && payment.order?.chatterId !== user.id)) throw new NotFoundException(); return payment; }

  async sales(query: any, chatterId?: string) {
    const where: Prisma.PpvSaleLedgerWhereInput = { ...(chatterId ? { chatterId } : {}), ...(query.chatterId ? { chatterId: query.chatterId } : {}), ...(query.from || query.to ? { occurredAt: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {}) };
    const orderScope: Prisma.PpvOrderWhereInput = { ...(chatterId ? { chatterId } : {}), ...(query.chatterId ? { chatterId: query.chatterId } : {}), ...(query.from || query.to ? { createdAt: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {}) };
    const [items, aggregate, pending, totalOrders] = await this.prisma.$transaction([this.prisma.ppvSaleLedger.findMany({ where, include: { chatter: { select: { id: true, username: true, name: true } }, order: { include: { conversation: true, media: true } }, payment: true }, orderBy: { occurredAt: query.order }, skip: query.page * query.limit, take: query.limit }), this.prisma.ppvSaleLedger.aggregate({ where, _sum: { grossUsd: true, netReceivedAmount: true }, _avg: { grossUsd: true }, _count: true }), this.prisma.ppvOrder.count({ where: { ...orderScope, status: 'PENDING' } }), this.prisma.ppvOrder.count({ where: orderScope })]);
    return { items, summary: { totalGrossSales: aggregate._sum.grossUsd ?? new Prisma.Decimal(0), successfulSalesCount: aggregate._count, averageSaleAmount: aggregate._avg.grossUsd ?? new Prisma.Decimal(0), netAgencyReceipts: aggregate._sum.netReceivedAmount ?? new Prisma.Decimal(0), pendingSales: pending, conversionRate: totalOrders ? new Prisma.Decimal(aggregate._count).div(totalOrders).mul(100) : new Prisma.Decimal(0) } };
  }

  private async findOrImportPayment(payload: NowPaymentsPaymentPayload, historical: boolean) {
    const providerPaymentId = this.stringValue(payload.payment_id); const orderId = this.stringValue(payload.order_id);
    const order = orderId ? await this.prisma.ppvOrder.findUnique({ where: { id: orderId } }) : null;
    const data = { ...this.paymentData(payload), originalPayload: payload as Prisma.InputJsonValue, isHistoricalImport: historical, ...(order ? { orderId: order.id } : {}) };
    if (providerPaymentId) return this.prisma.payment.upsert({ where: { providerPaymentId }, create: { provider: PaymentProvider.NOWPAYMENTS, amountUsd: this.decimal(payload.price_amount) ?? new Prisma.Decimal(0), ...data, status: order ? this.status(payload.payment_status) : PaymentStatus.LEGACY_UNASSIGNED }, update: { ...data, ...(order ? {} : { status: PaymentStatus.LEGACY_UNASSIGNED }) } });
    return this.prisma.payment.create({ data: { provider: PaymentProvider.NOWPAYMENTS, amountUsd: this.decimal(payload.price_amount) ?? new Prisma.Decimal(0), ...data, status: PaymentStatus.LEGACY_UNASSIGNED } });
  }
  private paymentData(payload: NowPaymentsPaymentPayload) { return { providerInvoiceId: this.stringValue(payload.invoice_id), providerPaymentId: this.stringValue(payload.payment_id), invoiceUrl: typeof payload.invoice_url === 'string' ? payload.invoice_url : undefined, status: this.status(payload.payment_status), cryptoCurrency: this.stringValue(payload.pay_currency)?.toUpperCase(), cryptoPaid: this.decimal(payload.actually_paid ?? payload.pay_amount), netReceivedAmount: this.decimal(payload.outcome_amount), netReceivedCurrency: this.stringValue(payload.outcome_currency)?.toUpperCase(), transactionHash: this.stringValue(payload.payin_hash), providerCreatedAt: this.date(payload.created_at), providerUpdatedAt: this.date(payload.updated_at), expiresAt: this.date(payload.expiration_estimate_date) }; }
  private status(value: unknown): PaymentStatus { const normalized = String(value ?? 'waiting').toUpperCase(); return (Object.values(PaymentStatus) as string[]).includes(normalized) ? normalized as PaymentStatus : PaymentStatus.WAITING; }
  private decimal(value: unknown) { try { return value === undefined || value === null || value === '' ? null : new Prisma.Decimal(String(value)); } catch { return null; } }
  private date(value: unknown) { const date = typeof value === 'string' ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date : null; }
  private stringValue(value: unknown) { return value === undefined || value === null || value === '' ? undefined : String(value); }
  private async failEvent(id: string, message: string) { await this.prisma.paymentWebhookEvent.update({ where: { id }, data: { processingError: message, processedAt: new Date() } }); }
  private startSync(kind: string, windowStart: Date, windowEnd: Date) { return this.prisma.paymentSyncRun.create({ data: { provider: PaymentProvider.NOWPAYMENTS, kind, windowStart, windowEnd } }); }
  private async assertAccountAccess(socialMediaId: string, userId: string, role: UserRole) { if (role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN || role === UserRole.MANAGER) return; const allowed = await this.prisma.socialMedia.findFirst({ where: { id: socialMediaId, OR: [{ restrictedAccess: false }, { addedById: userId }, { accessGrants: { some: { userId } } }] }, select: { id: true } }); if (!allowed) throw new ForbiddenException('No access to this Telegram account.'); }
  private async resolveAssignedChatter(socialMediaId: string, peerId: string, actor: { id: string; role: UserRole }) {
    const assignment = await this.prisma.telegramQueueEntry.findUnique({ where: { socialMediaId_peerId: { socialMediaId, peerId } }, include: { user: { select: { id: true, role: true, isActive: true } } } });
    if (!assignment?.user || assignment.user.role !== UserRole.CHATTEUR || !assignment.user.isActive) throw new BadRequestException('This conversation must be assigned to an active chatter before offering paid media.');
    if (actor.role === UserRole.CHATTEUR && assignment.userId !== actor.id) throw new ForbiddenException('This conversation is assigned to another chatter.');
    return assignment.userId;
  }
}
