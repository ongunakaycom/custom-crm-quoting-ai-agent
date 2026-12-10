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

/**
 * API paths that must stay reachable without a session so a user can
 * register, verify their email, sign in, or check service health.
 * Everything else under /api requires a verified session.
 */
const PUBLIC_API_PATHS = new Set([
  '/api/health',
  '/api/auth/register',
  '/api/auth/verify-email',
  '/api/auth/resend-verification',
  '/api/auth/login',
]);

/**
 * Default-deny guard for the whole /api namespace. Mounted before the route
 * table so a new endpoint is protected even if a developer forgets to add
 * requireAuth. Unauthenticated requests get 401; sessions whose email is not
 * verified get 403 and never reach a handler (including every POST).
 */
export function requireVerifiedApiAccess(db: DatabaseSync) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    if (request.method === 'OPTIONS') return next();
    if (PUBLIC_API_PATHS.has(request.originalUrl.split('?')[0] ?? '')) return next();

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
