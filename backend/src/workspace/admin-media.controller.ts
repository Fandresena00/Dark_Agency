import { Controller, Get } from '@nestjs/common';
import { Roles } from '../auth/decorators/auth.decorators.js';
import { UserRole } from '../generated/prisma/enums.js';
import { WorkspaceService } from './workspace.service.js';

/** Administrative read model for selecting an already connected model account. */
@Controller('admin/models')
export class AdminMediaController {
  constructor(private readonly workspace: WorkspaceService) {}

  @Get('available')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  available() { return this.workspace.listAvailableMediaModels(); }
}
