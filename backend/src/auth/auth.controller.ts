import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { CurrentUser, Public } from './decorators/auth.decorators.js';
import { ChangePasswordDto, LoginDto } from './dto/auth.dto.js';
import type { AuthenticatedUser } from './types/auth.types.js';
import { durationInSeconds } from './utils/token.utils.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/',
    };
  }

  private setTokens(
    response: Response,
    tokens: {
      accessToken: string;
      refreshToken: string;
      refreshExpiresAt: Date;
    },
  ) {
    response.cookie('access_token', tokens.accessToken, {
      ...this.cookieOptions(),
      maxAge:
        durationInSeconds(this.config.get('JWT_ACCESS_EXPIRES_IN', '15m')) *
        1000,
    });
    response.cookie('refresh_token', tokens.refreshToken, {
      ...this.cookieOptions(),
      maxAge: tokens.refreshExpiresAt.getTime() - Date.now(),
    });
  }

  private clearTokens(response: Response) {
    response.clearCookie('access_token', this.cookieOptions());
    response.clearCookie('refresh_token', this.cookieOptions());
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const tokens = await this.auth.login(body.username, body.password, request);
    this.setTokens(response, tokens);
    return { user: tokens.user, expiresAt: tokens.refreshExpiresAt };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.refresh(request.cookies?.refresh_token);
    this.setTokens(response, result);
    return { expiresAt: result.refreshExpiresAt };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @Public()
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    try {
      await this.auth.logoutByRefreshToken(request.cookies?.refresh_token);
    } finally {
      this.clearTokens(response);
    }
    return { success: true };
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logoutAll(user.id);
    this.clearTokens(response);
    return { success: true };
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @Patch('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
    );
    this.clearTokens(response);
  }
}
