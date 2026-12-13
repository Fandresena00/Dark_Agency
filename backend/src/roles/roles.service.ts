import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateRoleDto, UpdateRoleDto } from './dto/roles.dto.js';

const DEFAULT_ROLES = Object.values(UserRole);
const DEFAULT_PERMISSIONS = [
  'users.read',
  'users.manage',
  'teams.manage',
  'stats.read',
  'conversations.manage',
  'tasks.manage',
  'system.configure',
];
const DEFAULT_GRANTS: Partial<Record<UserRole, string[]>> = {
  ADMIN: [
    'users.read',
    'users.manage',
    'teams.manage',
    'stats.read',
    'conversations.manage',
    'tasks.manage',
  ],
  MANAGER: [
    'users.read',
    'teams.manage',
    'stats.read',
    'conversations.manage',
    'tasks.manage',
  ],
  CHATTEUR: ['conversations.manage', 'tasks.manage'],
  VIRTUAL_ASSISTANT: ['tasks.manage'],
};

@Injectable()
export class RolesService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    for (const name of DEFAULT_ROLES) {
      await this.prisma.role.upsert({
        where: { name },
        create: { name },
        update: {},
      });
    }
    for (const name of DEFAULT_PERMISSIONS) {
      await this.prisma.permission.upsert({
        where: { name },
        create: { name },
        update: {},
      });
    }
    for (const [roleName, permissionNames] of Object.entries(DEFAULT_GRANTS)) {
      const role = await this.prisma.role.findUnique({
        where: { name: roleName as UserRole },
      });
      if (!role) continue;
      for (const permissionName of permissionNames) {
        const permission = await this.prisma.permission.findUnique({
          where: { name: permissionName },
        });
        if (!permission) continue;
        await this.prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permission.id,
            },
          },
          create: { roleId: role.id, permissionId: permission.id },
          update: {},
        });
      }
    }
  }

  list() {
    return this.prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { permissions: true } } },
    });
  }

  async create(dto: CreateRoleDto) {
    if (dto.name === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Le rôle SUPER_ADMIN est réservé au compte unique',
      );
    }
    try {
      return await this.prisma.role.create({ data: dto });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ce rôle existe déjà');
      }
      throw error;
    }
  }

  async update(name: UserRole, dto: UpdateRoleDto) {
    if (name === UserRole.SUPER_ADMIN)
      throw new ForbiddenException('Le rôle SUPER_ADMIN est protégé');
    const role = await this.prisma.role.findUnique({ where: { name } });
    if (!role) throw new NotFoundException('Rôle introuvable');
    await this.prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { name },
        data:
          dto.description === undefined ? {} : { description: dto.description },
      });
      if (dto.permissionIds !== undefined) {
        await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
        if (dto.permissionIds.length) {
          await tx.rolePermission.createMany({
            data: dto.permissionIds.map((permissionId) => ({
              roleId: role.id,
              permissionId,
            })),
            skipDuplicates: true,
          });
        }
      }
    });
    return this.prisma.role.findUnique({ where: { name } });
  }
}
