import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators/auth.decorators.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CreateCreatorModelDto, UpdateCreatorModelDto } from './models.dto.js';
import { ModelsService } from './models.service.js';

@Controller('models')
export class ModelsController {
  constructor(private readonly models: ModelsService) {}

  @Get()
  list() {
    return this.models.list();
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  create(@Body() body: CreateCreatorModelDto) {
    return this.models.create(body);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  update(@Param('id') id: string, @Body() body: UpdateCreatorModelDto) {
    return this.models.update(id, body);
  }
}
