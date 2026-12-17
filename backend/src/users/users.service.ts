import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PasswordService } from '../auth/services/password.service.js';
import { hashToken } from '../auth/utils/token.utils.js';
import { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUserDto, UpdateUserDto } from './dto/users.dto.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async create(dto: CreateUserDto, actorRole: UserRole) {
    const role = dto.role ?? UserRole.VIRTUAL_ASSISTANT;
    this.assertRoleAssignable(role, actorRole);
    try {
      return await this.prisma.user.create({
        data: {
          username: dto.username.trim().toLowerCase(),
          email: dto.email?.trim().toLowerCase() || null,
          name: dto.name?.trim(),
          passwordHash: await this.passwords.hash(dto.password),
          role,
          activatedAt: new Date(),
        },
        select: this.publicFields(),
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'Le username ou l’adresse e-mail est déjà utilisé',
        );
      }
      throw error;
    }
  }

  list(page = 1, limit = 25, actorRole: UserRole = UserRole.ADMIN) {
    return this.prisma.user.findMany({
      where:
        actorRole === UserRole.SUPER_ADMIN
          ? {}
          : { role: { not: UserRole.SUPER_ADMIN } },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: this.publicFields(),
    });
  }

  async findOne(id: string, actorRole: UserRole = UserRole.ADMIN) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: this.publicFields(),
    });
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    if (
      user.role === UserRole.SUPER_ADMIN &&
      actorRole !== UserRole.SUPER_ADMIN
    ) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    return user;
  }

  async update(id: string, dto: UpdateUserDto, actorRole: UserRole) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (target.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException('Le super-admin est protégé');
    if (dto.role) this.assertRoleAssignable(dto.role, actorRole);
    try {
      return await this.prisma.user.update({
        where: { id },
        data: {
          ...(dto.username === undefined
            ? {}
            : { username: dto.username.trim().toLowerCase() }),
          ...(dto.email === undefined
            ? {}
            : { email: dto.email.trim().toLowerCase() }),
          ...(dto.name === undefined ? {} : { name: dto.name.trim() }),
          ...(dto.role === undefined ? {} : { role: dto.role }),
        },
        select: this.publicFields(),
      });
    } catch (error) {
      if (this.isUniqueViolation(error))
        throw new ConflictException(
          'Le username ou l’adresse e-mail est déjà utilisé',
        );
      throw error;
    }
  }

  async updateStatus(id: string, isActive: boolean, actorRole: UserRole) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (target.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException('Le super-admin ne peut pas être désactivé');
    this.assertTargetManageable(target.role, actorRole);
    const user = await this.prisma.user.update({
      where: { id },
      data: { isActive, ...(isActive ? { activatedAt: new Date() } : {}) },
      select: this.publicFields(),
    });
    if (!isActive) {
      await this.prisma.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return user;
  }

  async resetPassword(id: string, initiatedBy: string, actorRole: UserRole) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (target.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException(
        'Le mot de passe super-admin ne peut pas être réinitialisé ici',
      );
    this.assertTargetManageable(target.role, actorRole);
    const temporaryPassword = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          passwordHash: await this.passwords.hash(temporaryPassword),
          forcePasswordChange: true,
        },
      });
      await tx.passwordReset.create({
        data: {
          userId: id,
          initiatedBy,
          tokenHash: hashToken(temporaryPassword),
          expiresAt,
        },
      });
      await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    return { temporaryPassword, expiresAt };
  }

  async remove(id: string, actorId: string, actorRole: UserRole) {
    if (id === actorId) {
      throw new ForbiddenException('Vous ne pouvez pas supprimer votre compte');
    }
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (target.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Le super-admin est protégé');
    }
    this.assertTargetManageable(target.role, actorRole);

    await this.prisma.$transaction(async (tx) => {
      await tx.socialMedia.updateMany({
        where: { addedById: id },
        data: { addedById: actorId },
      });
      await tx.passwordReset.deleteMany({ where: { initiatedBy: id } });
      await tx.user.delete({ where: { id } });
    });
    return { deleted: true, id };
  }

  async updatePermissions(id: string, permissionIds: string[]) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (target.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Les permissions du super-admin ne sont pas modifiables',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.userPermission.deleteMany({ where: { userId: id } });
      if (permissionIds.length) {
        await tx.userPermission.createMany({
          data: permissionIds.map((permissionId) => ({
            userId: id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }
    });
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
        userPermissions: { include: { permission: true } },
      },
    });
  }

  private assertRoleAssignable(role: UserRole, actorRole: UserRole) {
    if (role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Le rôle SUPER_ADMIN ne peut être attribué que par le bootstrap',
      );
    }
    if (role === UserRole.ADMIN && actorRole !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Seul le super-admin peut gérer les administrateurs',
      );
    }
  }

  private assertTargetManageable(targetRole: UserRole, actorRole: UserRole) {
    if (targetRole === UserRole.ADMIN && actorRole !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Seul le super-admin peut gérer les administrateurs',
      );
    }
  }

  private publicFields() {
    return {
      id: true,
      username: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      activatedAt: true,
      forcePasswordChange: true,
      createdAt: true,
      updatedAt: true,
    } as const;
  }

  private isUniqueViolation(error: unknown): error is { code: string } {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }
}
