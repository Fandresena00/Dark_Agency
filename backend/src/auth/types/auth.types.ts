import type { Request } from 'express';
import type { UserRole } from '../../generated/prisma/enums.js';

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  role: UserRole;
  sessionId: string;
  forcePasswordChange: boolean;
  permissions: string[];
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
}
