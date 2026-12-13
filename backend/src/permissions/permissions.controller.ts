import { Controller, Get } from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums.js';
import { Roles } from '../auth/decorators/auth.decorators.js';
import { PermissionsService } from './permissions.service.js';

@Controller('permissions')
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class PermissionsController {
  constructor(private readonly permissions: PermissionsService) {}

  @Get()
  list() {
    return this.permissions.list();
  }
}
