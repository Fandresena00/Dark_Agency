import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { durationInSeconds } from './utils/token.utils.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { PasswordService } from './services/password.service.js';
import { PermissionsGuard } from './guards/permissions.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { ForcePasswordChangeGuard } from './guards/force-password-change.guard.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [
    PrismaModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
        if (Buffer.byteLength(secret) < 32) {
          throw new Error('JWT_ACCESS_SECRET must contain at least 32 bytes');
        }
        return {
          secret,
          signOptions: {
            expiresIn: durationInSeconds(
              config.get('JWT_ACCESS_EXPIRES_IN', '15m'),
            ),
            issuer: config.get('JWT_ISSUER', 'dark-agency-api'),
            audience: config.get('JWT_AUDIENCE', 'dark-agency-client'),
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    JwtStrategy,
    RolesGuard,
    PermissionsGuard,
    ForcePasswordChangeGuard,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useExisting: RolesGuard },
    { provide: APP_GUARD, useExisting: PermissionsGuard },
    { provide: APP_GUARD, useExisting: ForcePasswordChangeGuard },
  ],
  exports: [
    AuthService,
    PasswordService,
    JwtModule,
    RolesGuard,
    PermissionsGuard,
  ],
})
export class AuthModule {}
