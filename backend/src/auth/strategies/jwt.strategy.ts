import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AccessTokenPayload } from '../types/auth.types.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: { cookies?: Record<string, string> }) =>
          request.cookies?.access_token ?? null,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      issuer: config.get('JWT_ISSUER', 'dark-agency-api'),
      audience: config.get('JWT_AUDIENCE', 'dark-agency-client'),
      ignoreExpiration: false,
    });
  }

  async validate(payload: AccessTokenPayload) {
    const [user, session] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          userPermissions: { include: { permission: true } },
        },
      }),
      this.prisma.session.findUnique({ where: { id: payload.sid } }),
    ]);

    if (
      !user ||
      !session ||
      session.userId !== user.id ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      !user.isActive ||
      (user.lockedUntil && user.lockedUntil > new Date())
    ) {
      throw new UnauthorizedException();
    }

    const role = await this.prisma.role.findUnique({
      where: { name: user.role },
      include: { permissions: { include: { permission: true } } },
    });
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      name: user.name,
      role: user.role,
      sessionId: session.id,
      forcePasswordChange: user.forcePasswordChange,
      permissions: [
        ...(role?.permissions.map(({ permission }) => permission.name) ?? []),
        ...user.userPermissions.map(({ permission }) => permission.name),
      ],
    };
  }
}
