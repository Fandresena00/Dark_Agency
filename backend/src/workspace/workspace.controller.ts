import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../auth/types/auth.types.js';
import { UserRole } from '../generated/prisma/enums.js';
import {
  CreateInvoiceDto,
  CreateMediaDto,
  CreatePayoutDto,
  CreateSaleDto,
  CreateScriptDto,
  CreateShiftDto,
  UpdateWalletDto,
} from './workspace.dto.js';
import { WorkspaceService } from './workspace.service.js';

@Controller('workspace')
export class WorkspaceController {
  constructor(private readonly workspace: WorkspaceService) {}

  @Get('team')
  team() {
    return this.workspace.listTeam();
  }

  @Get('scripts')
  scripts(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.listScripts(user.id);
  }

  @Post('scripts')
  createScript(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateScriptDto,
  ) {
    return this.workspace.createScript(body, user.id, user.role);
  }

  @Delete('scripts/:id')
  removeScript(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.workspace.removeScript(id, user.id, user.role);
  }

  @Get('shifts')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGER)
  shifts(@Query('from') from?: string, @Query('to') to?: string) {
    return this.workspace.listShifts(from, to);
  }

  @Post('shifts')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGER)
  createShift(@Body() body: CreateShiftDto) {
    return this.workspace.createShift(body);
  }

  @Delete('shifts/:id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGER)
  removeShift(@Param('id', ParseUUIDPipe) id: string) {
    return this.workspace.removeShift(id);
  }

  @Get('sales')
  sales(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.workspace.listSales(user.id, user.role, from, to);
  }

  @Post('sales')
  createSale(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateSaleDto,
  ) {
    return this.workspace.createSale(body, user.id, user.role);
  }

  @Get('wallet')
  wallet(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.getWallet(user.id);
  }

  @Patch('wallet')
  updateWallet(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateWalletDto,
  ) {
    return this.workspace.updateWallet(user.id, body);
  }

  @Get('payouts')
  payouts(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.listPayouts(user.id, user.role);
  }

  @Post('payouts')
  createPayout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePayoutDto,
  ) {
    return this.workspace.createPayout(user.id, body);
  }

  @Get('invoices')
  invoices(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.listInvoices(user.id, user.role);
  }

  @Post('invoices')
  createInvoice(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateInvoiceDto,
  ) {
    return this.workspace.createInvoice(user.id, user.role, body);
  }

  @Get('media')
  media() {
    return this.workspace.listMedia();
  }


  @Post('media')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }),
  )
  uploadMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateMediaDto,
    @UploadedFile()
    file: {
      originalname: string;
      mimetype: string;
      size: number;
      buffer: Buffer;
    },
  ) {
    return this.workspace.createMedia(user.id, body, file);
  }

  @Get('media/:id/content')
  async mediaContent(@Param('id', ParseUUIDPipe) id: string) {
    const media = await this.workspace.mediaContent(id);
    return new StreamableFile(media.buffer, {
      type: media.mimeType,
      disposition: `inline; filename="${media.name.replace(/["\\\r\n]/g, '_')}"`,
    });
  }

  @Delete('media/:id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  removeMedia(@Param('id', ParseUUIDPipe) id: string) {
    return this.workspace.removeMedia(id);
  }
}
