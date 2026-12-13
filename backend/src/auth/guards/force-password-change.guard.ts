import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../types/auth.types.js';

const ALLOWED_PATHS = new Set([
  '/auth/me',
  '/auth/change-password',
  '/auth/logout',
  '/auth/logout-all',
]);

@Injectable()
export class ForcePasswordChangeGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.user?.forcePasswordChange && !ALLOWED_PATHS.has(request.path)) {
      throw new ForbiddenException(
        'Vous devez changer votre mot de passe avant de continuer',
      );
    }
    return true;
  }
}
