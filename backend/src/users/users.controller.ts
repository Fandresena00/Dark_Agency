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
} from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../auth/types/auth.types.js';
import {
  CreateUserDto,
  UpdateUserDto,
  UpdateUserPermissionsDto,
  UpdateUserStatusDto,
} from './dto/users.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  create(@Body() body: CreateUserDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.users.create(body, actor.role);
  }

  @Get()
  list(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 25,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.users.list(
      Math.max(1, page),
      Math.min(100, Math.max(1, limit)),
      actor.role,
    );
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.users.findOne(id, actor.role);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.users.update(id, body, actor.role);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.users.updateStatus(id, body.isActive, actor.role);
  }

  @Post(':id/reset-password')
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.users.resetPassword(id, actor.id, actor.role);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.users.remove(id, actor.id, actor.role);
  }

  @Patch(':id/permissions')
  @Roles(UserRole.SUPER_ADMIN)
  updatePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserPermissionsDto,
  ) {
    return this.users.updatePermissions(id, body.permissionIds);
  }
}
