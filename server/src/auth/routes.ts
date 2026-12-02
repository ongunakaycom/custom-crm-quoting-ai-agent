import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { HttpError } from '../errors.js';
import { extractToken, getAuthUser, requireAuth } from '../middleware/auth.js';
import { loginUser, registerUserAsync, revokeSession } from './service.js';

export function authRoutes(db: DatabaseSync) {
  const router = Router();

  router.post('/register', async (request, response, next) => {
    try {
      const { email, username, password } = request.body ?? {};
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new HttpError(400, 'A valid email is required.');
      }
      if (
        typeof username !== 'string' ||
        username.length < 3 ||
        username.length > 30 ||
        /[^a-zA-Z0-9_-]/.test(username)
      ) {
        throw new HttpError(400, 'Username must be 3-30 alphanumeric characters, underscores, or hyphens.');
      }
      if (typeof password !== 'string' || password.length < 8) {
        throw new HttpError(400, 'Password must be at least 8 characters.');
      }

      const { token, expiresAt } = await registerUserAsync(db, {
        email: email.trim().toLowerCase(),
        username: username.trim(),
        password,
      });

      response.status(201).json({ token, expiresAt });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === 'USER_ALREADY_EXISTS' ||
          (error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE')
      ) {
        throw new HttpError(409, 'User already exists.');
      }
      next(error);
    }
  });

  router.post('/login', async (request, response, next) => {
    try {
      const { emailOrUsername, password } = request.body ?? {};
      if (typeof emailOrUsername !== 'string' || emailOrUsername.trim().length === 0) {
        throw new HttpError(400, 'emailOrUsername is required.');
      }
      if (typeof password !== 'string' || password.length === 0) {
        throw new HttpError(400, 'password is required.');
      }

      const { userId, token, expiresAt } = await loginUser(
        db,
        emailOrUsername.trim(),
        password,
      );

      response.json({ userId, token, expiresAt });
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_CREDENTIALS') {
        throw new HttpError(401, 'Invalid email/username or password.');
      }
      next(error);
    }
  });

  router.post('/logout', requireAuth(db), (request, response) => {
    const token = extractToken(request);
    if (token) revokeSession(db, token);
    response.json({ ok: true });
  });

  router.get('/me', requireAuth(db), (request, response) => {
    response.json({ user: getAuthUser(request) });
  });

  return router;
}
