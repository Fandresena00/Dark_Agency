import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../auth/types/auth.types.js';
import { UserRole } from '../generated/prisma/enums.js';
import {
  AddTelegramQueueEntryDto,
  PinTelegramQueueEntryDto,
  TelegramSendMessageDto,
  TelegramStartLoginDto,
  TelegramTwoFactorDto,
  TelegramVerifyLoginDto,
  UpdateSocialMediaAccessDto,
  UpdateSocialMediaModelDto,
} from './telegram.dto.js';
import { TelegramService } from './telegram.service.js';

@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegram: TelegramService) {}

  @Get('accounts')
  accounts(@CurrentUser() user: AuthenticatedUser) {
    return this.telegram.listAccounts(user.id, user.role);
  }

  @Get('queue')
  queue(@CurrentUser() user: AuthenticatedUser) {
    return this.telegram.listQueueEntries(user.id, user.role);
  }

  @Post('queue')
  addToQueue(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: AddTelegramQueueEntryDto,
  ) {
    return this.telegram.addQueueEntry(
      body.socialMediaId,
      body.peerId,
      user.id,
      user.role,
    );
  }

  @Patch('queue/:entryId')
  pinQueueEntry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() body: PinTelegramQueueEntryDto,
  ) {
    return this.telegram.setQueueEntryPinned(entryId, user.id, body.isPinned);
  }

  @Post('queue/:entryId/activity')
  recordQueueActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Param('entryId', ParseUUIDPipe) entryId: string,
  ) {
    return this.telegram.recordQueueActivity(entryId, user.id);
  }

  @Delete('queue/:entryId')
  removeQueueEntry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('entryId', ParseUUIDPipe) entryId: string,
  ) {
    return this.telegram.removeQueueEntry(entryId, user.id);
  }

  @Post('login/start')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  startLogin(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: TelegramStartLoginDto,
  ) {
    return this.telegram.startLogin(
      user.id,
      body.phoneNumber,
      body.displayName,
    );
  }

  @Post('login/verify')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  verifyLogin(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: TelegramVerifyLoginDto,
  ) {
    return this.telegram.verifyLogin(
      user.id,
      body.phoneNumber,
      body.code,
      body.emailCode,
      user.role,
    );
  }

  @Post('login/2fa')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  verifyTwoFactor(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: TelegramTwoFactorDto,
  ) {
    return this.telegram.verifyTwoFactor(
      user.id,
      body.phoneNumber,
      body.password,
      user.role,
    );
  }

  @Get(':socialMediaId/dialogs')
  dialogs(
    @CurrentUser() user: AuthenticatedUser,
    @Param('socialMediaId') socialMediaId: string,
  ) {
    return this.telegram.getDialogs(socialMediaId, user.id, user.role);
  }

  @Get(':socialMediaId/dialogs/:peerId/messages')
  messages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('socialMediaId') socialMediaId: string,
    @Param('peerId') peerId: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 30,
    @Query('beforeId', new ParseIntPipe({ optional: true })) beforeId?: number,
  ) {
    return this.telegram.getMessages(
      socialMediaId,
      user.id,
      user.role,
      peerId,
      limit,
      beforeId,
    );
  }

  @Get(':socialMediaId/dialogs/:peerId/messages/:messageId/media')
  async messageMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('socialMediaId') socialMediaId: string,
    @Param('peerId') peerId: string,
    @Param('messageId', ParseIntPipe) messageId: number,
  ) {
    const media = await this.telegram.getMessageMedia(
      socialMediaId,
      user.id,
      user.role,
      peerId,
      messageId,
    );
    return new StreamableFile(media.stream, {
      type: media.mimeType,
      disposition: 'inline',
    });
  }

  @Get(':socialMediaId/dialogs/:peerId/profile-photo')
  async dialogProfilePhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('socialMediaId') socialMediaId: string,
    @Param('peerId') peerId: string,
  ) {
    const photo = await this.telegram.getDialogProfilePhoto(socialMediaId, user.id, user.role, peerId);
    if (!photo) return new Response(null, { status: 204 });
    return new StreamableFile(photo.buffer, { type: photo.mimeType, disposition: 'inline' });
  }

  @Get(':socialMediaId/profile-photo')
  async accountProfilePhoto(@CurrentUser() user: AuthenticatedUser, @Param('socialMediaId') socialMediaId: string) {
    const photo = await this.telegram.getAccountProfilePhoto(socialMediaId, user.id, user.role);
    if (!photo) return new Response(null, { status: 204 });
    return new StreamableFile(photo.buffer, { type: photo.mimeType, disposition: 'inline' });
  }

  @Post(':socialMediaId/messages')
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('socialMediaId') socialMediaId: string,
    @Body() body: TelegramSendMessageDto,
  ) {
    return this.telegram.sendMessage(
      socialMediaId,
      user.id,
      user.role,
      body.peerId,
      body.message,
      body.clientRequestId,
    );
  }

  @Patch(':socialMediaId/access')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateAccess(
    @CurrentUser() user: AuthenticatedUser,
    @Param('socialMediaId') socialMediaId: string,
    @Body() body: UpdateSocialMediaAccessDto,
  ) {
    return this.telegram.updateAccess(
      socialMediaId,
      user.id,
      body.restrictedAccess,
      body.userIds,
    );
  }

  @Patch(':socialMediaId/model')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateModel(
    @Param('socialMediaId') socialMediaId: string,
    @Body() body: UpdateSocialMediaModelDto,
  ) {
    return this.telegram.updateModel(socialMediaId, body.modelId);
  }

  @Delete(':socialMediaId')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  disconnect(
    @CurrentUser() user: AuthenticatedUser,
    @Param('socialMediaId') socialMediaId: string,
  ) {
    return this.telegram.disconnect(socialMediaId);
  }
}
