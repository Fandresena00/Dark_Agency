import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums.js';
import { Roles } from '../auth/decorators/auth.decorators.js';
import { CreateRoleDto, UpdateRoleDto } from './dto/roles.dto.js';
import { RolesService } from './roles.service.js';

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  list() {
    return this.roles.list();
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN)
  create(@Body() body: CreateRoleDto) {
    return this.roles.create(body);
  }

  @Patch(':name')
  @Roles(UserRole.SUPER_ADMIN)
  update(
    @Param('name', new ParseEnumPipe(UserRole)) name: UserRole,
    @Body() body: UpdateRoleDto,
  ) {
    return this.roles.update(name, body);
  }
}
