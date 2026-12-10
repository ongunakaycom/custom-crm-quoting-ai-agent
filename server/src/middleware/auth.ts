import { Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { HttpError } from '../errors.js';
import { findUserByToken, revokeSession } from '../auth/service.js';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function asAuthRequest(request: Request): AuthenticatedRequest {
  return request as AuthenticatedRequest;
}

export function getAuthUser(request: Request): AuthUser | undefined {
  return asAuthRequest(request).user;
}

export function requireAuth(db: DatabaseSync) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new HttpError(401, 'Unauthorized: Missing or invalid token.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const user = findUserByToken(db, token);
    if (!user) {
      throw new HttpError(401, 'Unauthorized: Session expired or invalid token.');
    }
    if (!user.emailVerified) {
      throw new HttpError(
        403,
        'Email verification required. Verify your email before using the demo.',
        'EMAIL_NOT_VERIFIED',
      );
    }

    asAuthRequest(request).user = user;
    next();
  };
}

export function optionalAuth(db: DatabaseSync) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const user = findUserByToken(db, token);
    asAuthRequest(request).user = user ?? undefined;
    next();
  };
}

export function extractToken(request: Request): string | undefined {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice('Bearer '.length).trim();
}
