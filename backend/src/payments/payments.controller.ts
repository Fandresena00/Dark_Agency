import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser, Public, Roles } from '../auth/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../auth/types/auth.types.js';
import { UserRole } from '../generated/prisma/client.js';
import { CreatePpvOrderDto, PaymentQueryDto, SalesQueryDto, SetPpvPriceDto } from './payments.dto.js';
import { PaymentsService } from './payments.service.js';
import type { NowPaymentsPaymentPayload } from './nowpayments.client.js';

@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('ppv/orders')
  @Roles(UserRole.CHATTEUR, UserRole.MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  createOrder(@CurrentUser() user: AuthenticatedUser, @Body() body: CreatePpvOrderDto) { return this.payments.createOrder(body, user); }

  @Post('ppv/orders/:id/payment-link')
  @Roles(UserRole.CHATTEUR, UserRole.MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  paymentLink(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) { return this.payments.createPaymentLink(id, user); }

  @Post('ppv/prices')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  setPrice(@Body() body: SetPpvPriceDto) { return this.payments.setPrice(body); }

  @Get('ppv/prices/:mediaId')
  price(@CurrentUser() user: AuthenticatedUser, @Param('mediaId', ParseUUIDPipe) mediaId: string, @Query('socialMediaId', ParseUUIDPipe) socialMediaId: string, @Query('conversationId', ParseUUIDPipe) conversationId: string) { return this.payments.getPrice(mediaId, socialMediaId, conversationId, user); }

  @Get('ppv/orders')
  orders(@CurrentUser() user: AuthenticatedUser, @Query('conversationId') conversationId?: string) { return this.payments.listOrders(user, conversationId); }

  @Get('ppv/orders/:id')
  order(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) { return this.payments.getOrder(id, user); }

  @Post('webhooks/nowpayments')
  @Public()
  webhook(@Body() body: NowPaymentsPaymentPayload, @Headers('x-nowpayments-sig') signature?: string) { return this.payments.receiveIpn(body, signature); }

  @Get('payments')
  paymentsList(@CurrentUser() user: AuthenticatedUser, @Query() query: PaymentQueryDto) { return this.payments.listPayments(query, user); }

  @Get('payments/:id')
  payment(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) { return this.payments.getPayment(id, user); }

  @Get('sales/me')
  mine(@CurrentUser() user: AuthenticatedUser, @Query() query: SalesQueryDto) { return this.payments.sales(query, user.id); }
  @Get('sales/me/summary')
  mySummary(@CurrentUser() user: AuthenticatedUser, @Query() query: SalesQueryDto) { return this.payments.sales({ ...query, page: 0, limit: 1 }, user.id).then((x) => x.summary); }
  @Get('sales/me/history')
  myHistory(@CurrentUser() user: AuthenticatedUser, @Query() query: SalesQueryDto) { return this.payments.sales(query, user.id); }

  @Get('admin/sales')
  @Roles(UserRole.MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  adminSales(@Query() query: SalesQueryDto) { return this.payments.sales(query); }
  @Get('admin/sales/summary')
  @Roles(UserRole.MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  adminSummary(@Query() query: SalesQueryDto) { return this.payments.sales({ ...query, page: 0, limit: 1 }).then((x) => x.summary); }
  @Get('admin/sales/chatters/:chatterId')
  @Roles(UserRole.MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  chatterSales(@Param('chatterId', ParseUUIDPipe) chatterId: string, @Query() query: SalesQueryDto) { return this.payments.sales(query, chatterId); }

  @Post('admin/payments/import-history')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  importHistory() { return this.payments.startHistoricalImport(); }

  @Get('admin/payments/sync-runs')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  syncRuns() { return this.payments.listSyncRuns(); }

  @Post('admin/payments/sync-runs/:id/resume')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  resumeImport(@Param('id', ParseUUIDPipe) id: string) { return this.payments.resumeHistoricalImport(id); }
}
