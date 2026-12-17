import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordService } from './services/password.service.js';
import {
  createOpaqueToken,
  durationInSeconds,
  hashToken,
} from './utils/token.utils.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private get refreshSeconds() {
    return durationInSeconds(
      this.config.get('REFRESH_TOKEN_EXPIRES_IN', '30d'),
    );
  }

  private async issueAccessToken(userId: string, sessionId: string) {
    return this.jwt.signAsync({ sub: userId, sid: sessionId });
  }

  async login(username: string, password: string, request: Request) {
    const normalizedUsername = username.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { username: normalizedUsername },
    });
    const validPassword = await this.passwords.verify(
      password,
      user?.passwordHash,
    );
    const now = new Date();
    const locked = Boolean(user?.lockedUntil && user.lockedUntil > now);
    let validTemporaryPassword = true;
    if (user?.forcePasswordChange && validPassword) {
      const reset = await this.prisma.passwordReset.findUnique({
        where: { tokenHash: hashToken(password) },
      });
      validTemporaryPassword = Boolean(
        reset &&
        reset.userId === user.id &&
        !reset.usedAt &&
        reset.expiresAt > now,
      );
    }
    const accepted = Boolean(
      user &&
      validPassword &&
      validTemporaryPassword &&
      user.isActive &&
      !locked,
    );

    await this.prisma.loginAttempt.create({
      data: {
        identifier: normalizedUsername,
        userId: user?.id,
        ipAddress: request.ip,
        succeeded: accepted,
      },
    });

    if (user?.forcePasswordChange && validPassword && !validTemporaryPassword) {
      throw new UnauthorizedException('Mot de passe temporaire expiré');
    }

    if (!accepted || !user) {
      if (user && !validPassword) {
        const failures = user.failedLoginAttempts + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: failures >= 5 ? 0 : failures,
            lockedUntil:
              failures >= 5
                ? new Date(now.getTime() + 15 * 60_000)
                : user.lockedUntil,
          },
        });
      }
      throw new UnauthorizedException(
        'Identifiants invalides ou compte indisponible',
      );
    }

    const refreshToken = createOpaqueToken();
    const expiresAt = new Date(now.getTime() + this.refreshSeconds * 1000);
    const session = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
      const created = await tx.session.create({
        data: {
          userId: user.id,
          userAgent: request.get('user-agent'),
          ipAddress: request.ip,
          expiresAt,
        },
      });
      await tx.refreshToken.create({
        data: {
          sessionId: created.id,
          tokenHash: hashToken(refreshToken),
          expiresAt,
        },
      });
      return created;
    });

    return {
      accessToken: await this.issueAccessToken(user.id, session.id),
      refreshToken,
      refreshExpiresAt: expiresAt,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        forcePasswordChange: user.forcePasswordChange,
      },
    };
  }

  async refresh(rawToken?: string) {
    if (!rawToken) throw new UnauthorizedException('Refresh token manquant');
    const tokenHash = hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { session: { include: { user: true } } },
    });
    if (!stored) throw new UnauthorizedException('Refresh token invalide');

    const now = new Date();
    if (stored.usedAt || stored.revokedAt) {
      await this.prisma.session.updateMany({
        where: { id: stored.sessionId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException(
        'Réutilisation du refresh token détectée',
      );
    }
    if (
      stored.expiresAt <= now ||
      stored.session.revokedAt ||
      stored.session.expiresAt <= now ||
      !stored.session.user.isActive
    ) {
      throw new UnauthorizedException('Session expirée ou révoquée');
    }

    const nextToken = createOpaqueToken();
    const expiresAt = new Date(now.getTime() + this.refreshSeconds * 1000);
    const rotated = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.refreshToken.updateMany({
        where: { id: stored.id, usedAt: null, revokedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return false;
      await tx.refreshToken.create({
        data: {
          sessionId: stored.sessionId,
          tokenHash: hashToken(nextToken),
          expiresAt,
        },
      });
      await tx.session.update({
        where: { id: stored.sessionId },
        data: { expiresAt },
      });
      return true;
    });
    if (!rotated) {
      await this.prisma.session.updateMany({
        where: { id: stored.sessionId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException(
        'Réutilisation du refresh token détectée',
      );
    }

    return {
      accessToken: await this.issueAccessToken(
        stored.session.userId,
        stored.sessionId,
      ),
      refreshToken: nextToken,
      refreshExpiresAt: expiresAt,
    };
  }

  async logout(sessionId: string) {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutByRefreshToken(rawToken?: string) {
    if (!rawToken) return;
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      select: { sessionId: true },
    });
    if (stored) await this.logout(stored.sessionId);
  }

  async logoutAll(userId: string) {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (
      !user ||
      !(await this.passwords.verify(currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException('Mot de passe actuel invalide');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'Le nouveau mot de passe doit être différent',
      );
    }
    const passwordHash = await this.passwords.hash(newPassword);
    const changedAt = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, forcePasswordChange: false },
      }),
      this.prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: changedAt },
      }),
      this.prisma.passwordReset.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: changedAt },
      }),
    ]);
  }

  assertCanManage(targetRole: string, actorRole: string) {
    if (targetRole === 'SUPER_ADMIN' || actorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Seul le super-admin peut gérer les rôles privilégiés',
      );
    }
  }
}
