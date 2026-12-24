import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { WorkspaceController } from './workspace.controller.js';
import { AdminMediaController } from './admin-media.controller.js';
import { WorkspaceService } from './workspace.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [WorkspaceController, AdminMediaController],
  providers: [WorkspaceService],
})
export class WorkspaceModule {}
